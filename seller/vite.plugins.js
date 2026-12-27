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
