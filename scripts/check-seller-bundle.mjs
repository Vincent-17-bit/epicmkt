// Fails the build when what every seller downloads before seeing anything grows past its budget.
//   npm run build -w seller && node scripts/check-seller-bundle.mjs
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const LIMIT_KIB = 170; // gzipped. Raise it only with a reason in the pull request.
const dist = fileURLToPath(new URL("../seller/dist", import.meta.url));
if (!existsSync(join(dist, "index.html"))) {
  console.error("seller/dist is missing: build the seller app first");
  process.exit(1);
}
const html = readFileSync(join(dist, "index.html"), "utf8");
const entry = [...html.matchAll(/<(?:script[^>]+src|link rel="modulepreload"[^>]+href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
const kib = entry.reduce((n, f) => n + gzipSync(readFileSync(join(dist, f))).length, 0) / 1024;
const maps = readdirSync(join(dist, "assets")).filter((f) => f.endsWith(".map"));

console.log(`seller entry JavaScript: ${kib.toFixed(0)} KiB gzipped (limit ${LIMIT_KIB})`);
if (!entry.length || kib > LIMIT_KIB) process.exitCode = 1;

// The font the first screen needs is preloaded, only Latin subsets ship, and the demo backend stays out of the live build.
const fail = (why) => {
  console.error(why);
  process.exitCode = 1;
};
if (!/<link rel="preload" as="font"[^>]*inter-latin-wght-normal[^>]*crossorigin/.test(html)) fail("the Latin Inter font is not preloaded");
const fonts = readdirSync(join(dist, "assets")).filter((f) => f.endsWith(".woff2"));
// Twemoji is the country-flag font: the browser fetches it only on a screen that shows a flag.
if (fonts.some((f) => !/^(inter-latin(-ext)?-wght-normal|TwemojiCountryFlags)-/.test(f))) fail(`unexpected font files: ${fonts.join(", ")}`);
if (entry.some((f) => readFileSync(join(dist, f), "utf8").includes("Demo-Passw0rd"))) fail("the demo backend is in the live entry JavaScript");
if (entry.some((f) => readFileSync(join(dist, f), "utf8").includes("GoTrueClient"))) fail("Supabase is back in the entry JavaScript: load it through api/lazyLive.js");
if (/<link rel="stylesheet"/.test(html)) fail("the entry stylesheet is not inlined, so it blocks the first paint again");
if (maps.length) {
  console.error(`source maps would be served publicly: ${maps.join(", ")}`);
  process.exitCode = 1;
}
