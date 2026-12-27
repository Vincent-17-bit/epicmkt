// Fails the build when what every seller downloads before seeing anything grows past its budget.
//   npm run build -w seller && node scripts/check-seller-bundle.mjs
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const LIMIT_KIB = 240; // gzipped. Raise it only with a reason in the pull request.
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
if (maps.length) {
  console.error(`source maps would be served publicly: ${maps.join(", ")}`);
  process.exitCode = 1;
}
