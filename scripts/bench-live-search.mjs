import { readFile } from "node:fs/promises";
import sharp from "sharp";

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const site = String(arg("site", "")).replace(/\/+$/, "");
const photo = arg("photo", "");
const runs = Math.min(Math.max(Number(arg("runs", 6)) || 6, 1), 8);
const views = Math.min(Math.max(Number(arg("views", 1)) || 1, 1), 8);
const legacy = process.argv.includes("--legacy");
const find = views === 8 ? "refine" : views === 1 ? "first" : "";
if (!site || !photo) {
  console.error("Usage: node scripts/bench-live-search.mjs --site=https://your-site --photo=<file or image address> [--runs=6] [--views=1]");
  process.exit(1);
}

const SIDE = 224;
const source = /^https?:\/\//i.test(photo) ? Buffer.from(await (await fetch(photo)).arrayBuffer()) : await readFile(photo);
const one = await sharp(source).rotate().flatten({ background: "#ffffff" }).resize(SIDE, SIDE, { fit: "fill" }).webp({ quality: 95 }).toBuffer();
const parts = Array.from({ length: views }, () => one);
const body = Buffer.alloc(1 + 4 * parts.length + parts.reduce((s, p) => s + p.length, 0));
body[0] = parts.length;
let at = 1 + 4 * parts.length;
parts.forEach((part, i) => {
  body.writeUInt32BE(part.length, 1 + 4 * i);
  part.copy(body, at);
  at += part.length;
});

const post = async (path, payload, type) => {
  const t = performance.now();
  const res = await fetch(`${site}${path}`, { method: "POST", headers: { "Content-Type": type }, body: payload });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, ms: performance.now() - t, json, timing: res.headers.get("server-timing") ?? "" };
};

const ping = async (path) => {
  const times = [];
  for (let i = 0; i < 5; i += 1) {
    const t = performance.now();
    await fetch(`${site}${path}`, { method: "GET" }).then((r) => r.arrayBuffer()).catch(() => null);
    times.push(performance.now() - t);
  }
  return times;
};

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const ms = (n) => `${n.toFixed(0)} ms`;
const rows = [];

for (let i = 0; i < runs; i += 1) {
  if (!legacy && find) {
    const one = await post(`/api/image-embed?find=${find}`, body, "application/x-epic-views");
    if (!one.ok) {
      console.log(`run ${i + 1}: failed with ${one.status}`);
      continue;
    }
    rows.push({ embed: one.ms, search: 0, total: one.ms, found: Array.isArray(one.json.results) ? one.json.results.length : -1, embedServer: one.timing, searchServer: "" });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    continue;
  }
  const embed = await post("/api/image-embed", body, "application/x-epic-views");
  if (!embed.ok) {
    console.log(`run ${i + 1}: embed failed with ${embed.status}`);
    continue;
  }
  const search = await post("/api/image-search", JSON.stringify({ embedding: embed.json.embeddings[0], limit: 48 }), "application/json");
  if (!search.ok) {
    console.log(`run ${i + 1}: search failed with ${search.status}`);
    continue;
  }
  rows.push({ embed: embed.ms, search: search.ms, total: embed.ms + search.ms, found: (search.json.results ?? []).length, embedServer: embed.timing, searchServer: search.timing });
  await new Promise((resolve) => setTimeout(resolve, 1500));
}

const idle = await ping("/api/image-search");
if (!rows.length) process.exit(1);
console.log(`live timing, ${site}, ${legacy || !find ? "two calls (embed, then search)" : "one call (embed and search together)"}, ${views} view${views > 1 ? "s" : ""} (the first run may include a cold start)`);
console.log("run  embed       search      total       results");
rows.forEach((r, i) => console.log(`${String(i + 1).padEnd(4)} ${ms(r.embed).padEnd(11)} ${ms(r.search).padEnd(11)} ${ms(r.total).padEnd(11)} ${r.found}`));
const warm = rows.slice(1);
const base = warm.length ? warm : rows;
console.log(`first run   ${ms(rows[0].total)}`);
console.log(`warm median ${ms(median(base.map((r) => r.total)))}  (embed ${ms(median(base.map((r) => r.embed)))}, search ${ms(median(base.map((r) => r.search)))})`);
console.log(`warm worst  ${ms(Math.max(...base.map((r) => r.total)))}`);
console.log(`network only (empty request, no work): median ${ms(median(idle))}, best ${ms(Math.min(...idle))}`);
console.log(`server time, last run: embed [${rows.at(-1).embedServer || "none"}]  search [${rows.at(-1).searchServer || "none"}]`);
