import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const dist = process.argv[2] || "client/dist";
const MAX_FIRST_LOAD_GZIP = 260_000;
const MAX_ENTRY_GZIP = 245_000;
const MAX_PRELOADS = 5;

const html = readFileSync(join(dist, "index.html"), "utf8");
const entry = html.match(/<script type="module"[^>]*src="([^"]+)"/)?.[1];
const preloads = [...html.matchAll(/<link rel="modulepreload"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
const gz = (p) => gzipSync(readFileSync(join(dist, p))).length;

const failures = [];
if (!/<div id="root"><div[^>]*>[\s\S]*<h1[^>]*>Find trusted local businesses/.test(html)) failures.push("first-screen shell missing from index.html");
if (!entry) failures.push("no module entry in index.html");
if (!html.includes("__epicBrowse")) failures.push("early browse script missing from index.html");
if (preloads.length > MAX_PRELOADS) failures.push(`${preloads.length} modulepreload links, cap ${MAX_PRELOADS}`);

const entrySize = entry ? gz(entry) : 0;
const firstLoad = entrySize + preloads.reduce((sum, p) => sum + gz(p), 0);
if (entrySize > MAX_ENTRY_GZIP) failures.push(`entry ${entrySize} B gzip, cap ${MAX_ENTRY_GZIP}`);
if (firstLoad > MAX_FIRST_LOAD_GZIP) failures.push(`first load ${firstLoad} B gzip, cap ${MAX_FIRST_LOAD_GZIP}`);

console.log(JSON.stringify({ entry, entryGzip: entrySize, preloads: preloads.length, firstLoadGzip: firstLoad }));
if (failures.length) {
  for (const f of failures) console.error(f);
  process.exit(1);
}
