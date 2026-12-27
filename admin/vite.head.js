// Two changes to the built index.html:
//  - the small sign-in stylesheet is written into the page, so no request blocks the first paint, and the body font is
//    found from the page itself instead of after a second file;
//  - the database connection (used at sign-in) is opened early.
// A font preload was measured and left out: it competed with the code and made the first paint later.
import { loadEnv } from "vite";

export default function headHints() {
  let supabase = "";
  return {
    name: "admin-head-hints",
    configResolved(config) {
      supabase = loadEnv(config.mode, config.envDir || config.root, "VITE_").VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
    },
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        const tags = [];
        html = html.replace(/<link rel="stylesheet"[^>]*href="\/([^"]+\.css)"[^>]*>/g, (link, name) => {
          const css = ctx.bundle?.[name]?.source;
          return css ? `<style>${String(css).replace(/<\/style/gi, "<\\/style")}</style>` : link;
        });
        if (supabase.startsWith("https://")) tags.push({ tag: "link", attrs: { rel: "preconnect", href: new URL(supabase).origin, crossorigin: "" }, injectTo: "head" });
        return { html, tags };
      },
    },
  };
}
