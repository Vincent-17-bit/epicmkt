import { earlyFlashScript } from "./build/earlyFlashScript.js";
import { earlyBrowseScript } from "./build/earlyBrowseScript.js";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { build as viteBuild, defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { buildSiteJsonLd, jsonLdTag, keywordsContent, resolveSiteUrl, verificationTags } from "./seo.js";
import { cspMeta } from "./build/cspMeta.js";

const requireSupabase = () => ({
  name: "require-supabase-env",
  apply: "build",
  configResolved(config) {
    if (config.mode !== "production" || config.env.VITE_ALLOW_MOCK_BUILD === "true") return;
    const missing = ["VITE_SUPABASE_URL", "VITE_SUPABASE_ANON_KEY"].filter((name) => !config.env[name]);
    if (missing.length) {
      throw new Error(`Production build needs ${missing.join(" and ")}. Flash sales and the clock must come from Supabase. Set VITE_ALLOW_MOCK_BUILD=true only for a demo build.`);
    }
  }
});

// Share tags need absolute urls. index.html writes them as __SITE_URL__/..., filled at build time from VITE_SITE_URL, or from the
// production domain Vercel reports (see resolveSiteUrl in seo.js), so epicmkt.vercel.app works with no setup and a new domain
// is picked up as soon as it is the project's production domain. With neither, the urls stay site-relative (fine for local use).
const siteUrlInHtml = (site) => ({
  name: "site-url-in-html",
  transformIndexHtml: (html) => html.replaceAll("__SITE_URL__", site)
});

// Fills the placeholders in index.html that need data: keywords, the Google/Bing "this site is mine" tags, and the JSON-LD that
// tells search engines what EpicMKT is (website, organization, installable app).
const seoHead = (site, env) => ({
  name: "seo-head",
  transformIndexHtml: (html) =>
    html
      .replaceAll("__KEYWORDS__", keywordsContent())
      .replace("<!--SEO_VERIFY-->", verificationTags(env))
      .replace(
        "<!--SEO_JSONLD-->",
        jsonLdTag(
          buildSiteJsonLd({
            site,
            socials: [env.VITE_SOCIAL_FACEBOOK, env.VITE_SOCIAL_INSTAGRAM, env.VITE_SOCIAL_TIKTOK, env.VITE_SOCIAL_X],
            email: env.VITE_CONTACT_EMAIL,
            phone: env.VITE_CONTACT_PHONE
          })
        )
      )
});

// Opens the connection to Supabase (DNS, TCP, TLS) while the page is still parsing, so the first data request and the first
// pictures do not pay for it. Skipped when no Supabase URL is set (demo and test builds).
const preconnectOrigins = () => {
  let origins = [];
  return {
    name: "preconnect-media",
    configResolved(config) {
      const origin = (value) => {
        try {
          return new URL(String(value ?? "")).origin;
        } catch {
          return "";
        }
      };
      // Supabase carries the data; Cloudinary's CDN carries every picture, so its connection is opened early too.
      const cloud = String(config.env.VITE_CLOUDINARY_CLOUD_NAME ?? "").trim();
      // <img> tags load without CORS, so the picture host is preconnected without `crossorigin` (a different pool would go unused).
      origins = [{ href: origin(config.env.VITE_SUPABASE_URL), cors: true }, { href: cloud ? "https://res.cloudinary.com" : "", cors: false }].filter((o) => o.href);
    },
    transformIndexHtml: (html) =>
      origins.length
        ? html.replace("</title>", `</title>\n    ${origins.map((o) => `<link rel="preconnect" href="${o.href}"${o.cors ? " crossorigin" : ""} />\n    <link rel="dns-prefetch" href="${o.href}" />`).join("\n    ")}`)
        : html
  };
};

// Starts the flash-sales request while index.html is still being parsed. Without this the request is made by the app, which first has
// to download, parse and run a few hundred KB of script, so the first picture (the largest paint on the page) waited behind all of it.
// The pending answer is left on window.__epicFlash; client/src/api/flash/early.js uses it once, if fresh, and otherwise the app asks
// itself exactly as before. It is the same public read the app makes (same URL, same public key), so it exposes nothing new.
const earlyBrowseFetch = () => ({
  name: "early-browse-fetch",
  apply: "build",
  transformIndexHtml: (html) => html.replace("</title>", `</title>\n    ${earlyBrowseScript()}`)
});

const earlyFlashFetch = () => {
  let url = "";
  let key = "";
  return {
    name: "early-flash-fetch",
    apply: "build",
    configResolved(config) {
      url = String(config.env.VITE_SUPABASE_URL ?? "").replace(/\/+$/, "");
      key = String(config.env.VITE_SUPABASE_ANON_KEY ?? "");
    },
    transformIndexHtml: (html) => {
      if (!url || !key) return html;
      const script = earlyFlashScript({ url, key });
      return html.replace("</title>", `</title>\n    ${script}`);
    }
  };
};

// The text font is named inside the stylesheet, so the browser only learns about it after the CSS has downloaded and parsed. Preloading
// it here lets it download alongside the CSS instead of after it. Only the Latin subset is preloaded (the one every page uses).
const preloadFont = () => ({
  name: "preload-inter",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(html, ctx) {
      const file = Object.keys(ctx.bundle ?? {}).find((name) => /inter-latin-wght-normal-[\w-]+\.woff2$/.test(name));
      return file ? html.replace("</title>", `</title>\n    <link rel="preload" href="/${file}" as="font" type="font/woff2" crossorigin />`) : html;
    }
  }
});

const shellStubs = () => ({
  name: "shell-stubs",
  resolveId: (id) => (id === "virtual:pwa-register/react" ? "\0pwa-stub" : null),
  load: (id) => (id === "\0pwa-stub" ? "export const useRegisterSW = () => ({ needRefresh: [false, () => {}], offlineReady: [false, () => {}], updateServiceWorker: async () => {} });" : null)
});

const prerenderShell = () => {
  let config;
  let rendered;
  const render = async () => {
    const cache = fileURLToPath(new URL("./node_modules/.cache", import.meta.url));
    mkdirSync(cache, { recursive: true });
    const out = mkdtempSync(join(cache, "epic-shell-"));
    process.env.EPIC_SHELL_BUILD = "1";
    try {
      await viteBuild({
        configFile: fileURLToPath(import.meta.url),
        mode: config.mode,
        logLevel: "error",
        build: { ssr: "src/shell/render.jsx", outDir: out, emptyOutDir: true, sourcemap: false, minify: false, ssrEmitAssets: false },
        ssr: { noExternal: [/^@epicmkt\//] }
      });
      const mod = await import(pathToFileURL(join(out, "render.js")).href);
      return await mod.renderShell();
    } finally {
      delete process.env.EPIC_SHELL_BUILD;
      rmSync(out, { recursive: true, force: true });
    }
  };
  return {
    name: "prerender-shell",
    apply: "build",
    configResolved(c) {
      config = c;
    },
    transformIndexHtml: {
      order: "post",
      async handler(html) {
        try {
          rendered ??= render();
          return html.replace('<div id="root"></div>', `<div id="root">${await rendered}</div><script>if(location.pathname!=="/")document.getElementById("root").textContent=""</script>`);
        } catch (error) {
          console.warn("First-screen shell skipped:", error);
          return html;
        }
      }
    }
  };
};

const HOME_CHUNKS = ["src/api/applications/readClient.js", "src/components/home/FeaturedStores.jsx"];

const preloadHomeChunks = () => ({
  name: "preload-home-chunks",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(html, ctx) {
      const chunks = Object.values(ctx.bundle ?? {}).filter((c) => c.type === "chunk");
      const byFile = new Map(chunks.map((c) => [c.fileName, c]));
      const wanted = new Set();
      const add = (file) => {
        if (wanted.has(file) || !byFile.has(file)) return;
        wanted.add(file);
        byFile.get(file).imports.forEach(add);
      };
      chunks.filter((c) => c.facadeModuleId && HOME_CHUNKS.some((m) => c.facadeModuleId.endsWith(m))).forEach((c) => add(c.fileName));
      const entry = html.match(/<script type="module"[^>]*src="\/([^"]+)"/)?.[1];
      const skip = new Set([entry, ...[...html.matchAll(/<link rel="modulepreload"[^>]*href="\/([^"]+)"/g)].map((m) => m[1])]);
      const files = [...wanted].filter((f) => !skip.has(f));
      if (!files.length) return html;
      const script = `<script>(function(){if(location.pathname!=="/")return;${JSON.stringify(files)}.forEach(function(f){var l=document.createElement("link");l.rel="modulepreload";l.href="/"+f;document.head.appendChild(l)})})();</script>`;
      return html.replace("</title>", `</title>\n    ${script}`);
    }
  }
});

// The main stylesheet is small, and the page can paint nothing until script has run anyway, so a separate request for it only adds a round
// trip in front of the first paint. Inlining it removes that request; the picture, spacing and fonts still arrive styled, so nothing flashes.
const inlineMainCss = () => ({
  name: "inline-main-css",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(html, ctx) {
      return html.replace(/<link rel="stylesheet"[^>]*href="\/(assets\/[^"]+\.css)"[^>]*>/, (tag, file) => {
        const css = ctx.bundle?.[file]?.source;
        return typeof css === "string" ? `<style>${css.replace(/<\/style/gi, "<\\/style")}</style>` : tag;
      });
    }
  }
});

// The first screen needs the flash-sales code, which the app only asks for after the main script has run, and that code pulls in a few
// more files one step at a time. Naming them up front lets the browser fetch them alongside the main script instead of after it.
const preloadFlashChunks = () => ({
  name: "preload-flash-chunks",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(html, ctx) {
      const chunks = Object.values(ctx.bundle ?? {}).filter((item) => item.type === "chunk");
      const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
      const start = chunks.find((chunk) => String(chunk.facadeModuleId ?? "").replace(/\\/g, "/").endsWith("/src/api/flash/live.js"));
      if (!start) return html;
      const wanted = new Set();
      const walk = (chunk) => {
        if (wanted.has(chunk.fileName) || chunk.isEntry) return;
        wanted.add(chunk.fileName);
        chunk.imports.forEach((name) => byName.has(name) && walk(byName.get(name)));
      };
      walk(start);
      const links = [...wanted].map((file) => `<link rel="modulepreload" crossorigin href="/${file}" />`).join("\n    ");
      return links ? html.replace("</title>", `</title>\n    ${links}`) : html;
    }
  }
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const site = resolveSiteUrl(env, process.env);
  return {
    // The app reads VITE_SITE_URL for its own canonical links; hand it the resolved address so it matches the server's.
    define: site ? { "import.meta.env.VITE_SITE_URL": JSON.stringify(site) } : {},
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: "./src/test/setup.js",
      css: false
    },
    resolve: {
      alias: mode === "test" ? [{ find: /^.*\/readClient\.js$/, replacement: fileURLToPath(new URL("./src/api/applications/supabaseClient.js", import.meta.url)) }] : env.VITE_SUPABASE_URL && mode === "production" ? [{ find: /^@epicmkt\/backend(\/store)?$/, replacement: fileURLToPath(new URL("./src/api/liveBackend.js", import.meta.url)) }] : []
    },
    build: {
      // Ships .map files next to the bundles so production errors and Lighthouse can see the original source. The service worker
      // precache pattern below does not include .map, so installed apps never download them.
      sourcemap: true,
      rollupOptions: {
        onwarn(warning, warn) {
          if (warning.code === "MISSING_EXPORT" && String(warning.exporter).endsWith("liveBackend.js")) return;
          warn(warning);
        }
      }
    },
    plugins: process.env.EPIC_SHELL_BUILD === "1" ? [shellStubs(), react()] : [
      requireSupabase(),
      siteUrlInHtml(site),
      seoHead(site, env),
      preconnectOrigins(),
      earlyFlashFetch(),
      earlyBrowseFetch(),
      preloadHomeChunks(),
      preloadFont(),
      prerenderShell(),
      preloadFlashChunks(),
      inlineMainCss(),
      react(),
      VitePWA({
        registerType: "prompt",
        includeAssets: ["favicon.svg", "apple-touch-icon.png"],
        manifest: {
          // A fixed id keeps the installed app the same app even if the start url ever changes.
          id: "/",
          name: "EpicMKT: Find local businesses near you, worldwide",
          short_name: "EpicMKT",
          description: "Find local businesses near you, anywhere in the world: barbershops, pharmacies, restaurants, repair shops, gyms and more. Call, WhatsApp or get directions in one tap.",
          lang: "en",
          dir: "ltr",
          start_url: "/",
          scope: "/",
          display: "standalone",
          display_override: ["standalone", "minimal-ui"],
          theme_color: "#FFFFFF",
          background_color: "#F3F4F6",
          // TODO: add `screenshots` (one wide, one narrow) so the install prompt can show a richer card. They must be real
          // captures of the live app with real listings, and a demo build only has mock data, so none are shipped yet:
          //   screenshots: [
          //     { src: "/screenshot-wide.png", sizes: "1280x720", type: "image/png", form_factor: "wide", label: "Browse local businesses" },
          //     { src: "/screenshot-narrow.png", sizes: "540x720", type: "image/png", form_factor: "narrow", label: "Find a business near you" }
          //   ]
          categories: ["business", "lifestyle", "shopping"],
          prefer_related_applications: false,
          shortcuts: [
            { name: "Flash sales", short_name: "Flash sales", description: "Deals running right now", url: "/flash", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] },
            { name: "Offers", short_name: "Offers", description: "Deals and discounts nearby", url: "/offers", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] },
            { name: "Search businesses", short_name: "Search", description: "Find a business near you", url: "/search", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] }
          ],
          icons: [
            { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
            { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
            { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
          ]
        },
        workbox: {
          // A fixed build takes over installed apps at once, so a device stuck on an old or broken copy heals on its next visit.
          skipWaiting: true,
          clientsClaim: true,
          globPatterns: ["**/*.{js,css,html,svg,png,webp,woff2}"],
          // The share picture is only for link previews and search results; phones never need it offline.
          globIgnores: ["og-image.png"],
          navigateFallback: "/index.html",
          // These are served by the edge handlers in client/api, so a visitor who has the app installed still reaches them.
          navigateFallbackDenylist: [/^\/api\//, /^\/sitemap\.xml$/, /^\/robots\.txt$/],
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              urlPattern: ({ url }) => /\/rest\/v1\/(public_flash_sales|public_items|public_businesses)/.test(url.pathname),
              handler: "NetworkFirst",
              options: {
                cacheName: "flash-api",
                networkTimeoutSeconds: 4,
                expiration: { maxEntries: 20, maxAgeSeconds: 60 },
                cacheableResponse: { statuses: [200] }
              }
            },
            {
              urlPattern: ({ url }) => /\/rest\/v1\/categories/.test(url.pathname),
              handler: "NetworkFirst",
              options: {
                cacheName: "categories-api",
                networkTimeoutSeconds: 4,
                expiration: { maxEntries: 5, maxAgeSeconds: 60 * 60 * 24 },
                cacheableResponse: { statuses: [200] }
              }
            },
            {
              // Pictures and videos are cached on the device, so a product seen once is not downloaded again.
              urlPattern: ({ request, url }) =>
                request.destination === "image" && (url.hostname === "res.cloudinary.com" || /\/storage\/v1\/(object|render\/image)\/public\//.test(url.pathname)),
              handler: "CacheFirst",
              options: {
                cacheName: "media-images",
                expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30, purgeOnQuotaError: true },
                cacheableResponse: { statuses: [0, 200] }
              }
            },
            {
              urlPattern: ({ url }) => url.pathname.includes("/rpc/get_server_time"),
              handler: "NetworkOnly"
            }
          ]
        }
      }),
      cspMeta()
    ]
  };
});
