import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

// The strict half of the buyer site's content policy. vercel.json sends the broad half as a header (framing, where data may go);
// this one, written into the built page, lists the exact inline scripts by hash, which a fixed header file cannot do because
// three of them change with every build. A browser enforces both, so a script must pass the header AND this list.
export const TURNSTILE = "https://challenges.cloudflare.com";

// Photo search falls back to running its model in the browser, which loads ONNX Runtime from jsDelivr: that one package and
// version only, never the whole CDN (anyone can publish to it).
export const onnxSource = () => {
  const require = createRequire(import.meta.url);
  const transformers = require.resolve("@huggingface/transformers");
  const entry = createRequire(transformers).resolve("onnxruntime-web");
  const root = entry.slice(0, entry.lastIndexOf("onnxruntime-web") + "onnxruntime-web".length);
  const { version } = JSON.parse(readFileSync(`${root}/package.json`, "utf8"));
  return `https://cdn.jsdelivr.net/npm/onnxruntime-web@${version}/dist/`;
};

const INLINE = /<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/gi;

export const scriptHashes = (html) =>
  [...html.matchAll(INLINE)]
    .filter(([, attrs]) => !/type=["']application\/(ld\+)?json/i.test(attrs))
    .map(([, , body]) => `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`);

export const scriptPolicy = (html, onnx) =>
  ["script-src 'self' 'wasm-unsafe-eval' blob:", TURNSTILE, onnx, ...scriptHashes(html)].filter(Boolean).join(" ");

export const cspMeta = () => ({
  name: "csp-meta",
  apply: "build",
  enforce: "post",
  transformIndexHtml: {
    order: "post",
    handler(html) {
      const meta = `<meta http-equiv="Content-Security-Policy" content="${scriptPolicy(html, onnxSource())}" />`;
      return html.replace(/<meta charset="UTF-8" \/>/i, (tag) => `${tag}\n    ${meta}`);
    }
  }
});
