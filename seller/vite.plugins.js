import { mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

/** Preloads the Latin Inter file, which the browser would otherwise find only after reading the CSS. */
export const preloadFont = () => ({
  name: "preload-font",
  transformIndexHtml: {
    order: "post",
    handler(html, { bundle }) {
      const file = Object.keys(bundle ?? {}).find((f) => /inter-latin-wght-normal-.*\.woff2$/.test(f));
      if (!file) return html;
      return [{ tag: "link", attrs: { rel: "preload", as: "font", type: "font/woff2", href: `/${file}`, crossorigin: "" }, injectTo: "head-prepend" }];
    },
  },
});

/** Puts the entry stylesheet inside index.html, so the first paint does not wait for a second request. */
export const inlineCss = () => ({
  name: "inline-css",
  transformIndexHtml: {
    order: "post",
    handler(html, { bundle }) {
      if (!bundle) return html;
      // The file stays in dist: a lazy page that lists it as a dependency can still fetch it.
      return html.replace(/<link rel="stylesheet"[^>]*href="\/([^"]+\.css)"[^>]*>/g, (tag, file) => (bundle[file] ? `<style>${bundle[file].source}</style>` : tag));
    },
  },
});

/**
 * vercel.json lets the page talk to *.supabase.co only. A project on any other address would deploy and then be
 * blocked by the browser, so the build stops instead and the last good deploy stays up.
 */
export const supabaseAllowedByPolicy = () => ({
  name: "supabase-allowed-by-policy",
  apply: "build",
  configResolved(config) {
    const url = config.env.VITE_SUPABASE_URL;
    if (url && !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)) {
      throw new Error("VITE_SUPABASE_URL is not a *.supabase.co address. Add it to connect-src in seller/vercel.json and to this check.");
    }
  },
});

/** Moves every .map from dist/assets to sourcemaps/, which is never deployed. */
export const privateSourceMaps = () => {
  let out;
  let dest;
  return {
    name: "private-source-maps",
    apply: "build",
    configResolved(config) {
      out = resolve(config.root, config.build.outDir, config.build.assetsDir);
      dest = resolve(config.root, "sourcemaps");
    },
    closeBundle() {
      rmSync(dest, { recursive: true, force: true });
      mkdirSync(dest, { recursive: true });
      for (const f of readdirSync(out)) if (f.endsWith(".map")) renameSync(join(out, f), join(dest, f));
    },
  };
};
