import { createDb } from "./lib/supabase-db.mjs";
import { MODEL } from "./lib/image-index.mjs";
import { parseAugPath } from "./lib/image-augment.mjs";
import { dot, parseVector } from "./lib/image-eval.mjs";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (scripts/.env).");
  process.exit(1);
}
const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const model = arg("model", MODEL);
const floor = Number(arg("floor", 0.7));
const margin = Number(arg("margin", 0.06));
const weight = Number(arg("text-weight", 0));
const db = createDb(url, key);

async function pages(table, columns, order, filter) {
  const all = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from(table).select(columns);
    if (filter) q = filter(q);
    for (const col of order) q = q.order(col);
    q = q.range(from, from + 999);
    const { data, error } = await q;
    if (error) throw new Error(`${table}: ${error.message}`);
    all.push(...data);
    if (data.length < 1000) return all;
  }
}

const rows = (await pages("item_image_embeddings", "item_id,image_path,embedding", ["item_id", "image_path"], (q) => q.eq("model", model))).map((r) => ({ itemId: r.item_id, path: r.image_path, vec: parseVector(r.embedding), ...parseAugPath(r.image_path) }));
if (!rows.length) {
  console.error(`No embeddings for model ${model}.`);
  process.exit(1);
}
const textVectors = new Map((await pages("item_text_embeddings", "item_id,embedding", ["item_id"], (q) => q.eq("model", model))).map((r) => [r.item_id, parseVector(r.embedding)]));
const items = await pages("items", "id,name", ["id"]);
const names = new Map(items.map((i) => [i.id, i.name]));
const real = rows.filter((r) => !r.aug);

const STOP = new Set(["the", "and", "with", "for", "pack", "set", "black", "white", "red", "blue", "green", "large", "small", "classic", "fresh", "assorted"]);
const words = (id) => new Set((String(names.get(id) ?? "").toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !STOP.has(w)));
const related = (a, b) => [...words(a)].some((w) => words(b).has(w));
const pct = (n) => `${(n * 100).toFixed(1)}%`;
const pad = (t, w) => (String(t).length >= w ? String(t).slice(0, w) : String(t) + " ".repeat(w - String(t).length));
const label = (id) => names.get(id) ?? id.slice(0, 8);

function search(query, skip) {
  const best = new Map();
  for (const r of rows) {
    if (skip(r)) continue;
    const s = dot(query, r.vec);
    if (s > (best.get(r.itemId) ?? -1)) best.set(r.itemId, s);
  }
  const scored = [...best.entries()].map(([itemId, image]) => {
    const text = weight > 0 ? textVectors.get(itemId) : null;
    return { itemId, image, score: text ? (1 - weight) * image + weight * dot(query, text) : image };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored;
}

const keep = (scored, min) => {
  const top = scored[0]?.score ?? 0;
  return scored.filter((s) => s.image >= min && s.score >= top - margin);
};

const counts = new Map();
for (const r of real) counts.set(r.itemId, (counts.get(r.itemId) ?? 0) + 1);

console.log(`cross-kind test (${model}) floor ${floor} margin ${margin} text weight ${weight}\n`);

const inCatalogue = [];
for (const q of real) {
  if (counts.get(q.itemId) < 2) continue;
  const scored = search(q.vec, (r) => r === q || (r.itemId === q.itemId && r.aug && r.base === q.base));
  const shown = keep(scored, floor);
  const extras = shown.filter((s) => s.itemId !== q.itemId);
  inCatalogue.push({ id: q.itemId, found: shown.some((s) => s.itemId === q.itemId), extras: extras.length, cross: extras.filter((e) => !related(q.itemId, e.itemId)).length });
}
const totalQ = inCatalogue.length;
console.log("A. photo of a product we sell (leave-one-out), what the shopper sees at this floor");
console.log(`queries ${totalQ}   true match shown ${pct(inCatalogue.filter((x) => x.found).length / totalQ)}`);
console.log(`searches that also show other products ${pct(inCatalogue.filter((x) => x.extras).length / totalQ)}   unrelated-kind extras ${pct(inCatalogue.filter((x) => x.cross).length / totalQ)}   avg extras ${(inCatalogue.reduce((s, x) => s + x.extras, 0) / totalQ).toFixed(2)}\n`);

const held = new Map();
for (const q of real) {
  const scored = search(q.vec, (r) => r.itemId === q.itemId);
  const top = scored[0];
  if (!top) continue;
  const list = held.get(q.itemId) ?? [];
  list.push({ wrong: top.itemId, sim: top.image });
  held.set(q.itemId, list);
}
console.log("B. photo of a product we do NOT sell (that product held out): what it gets matched to");
console.log(`${pad("held-out product", 40)} ${pad("photos", 7)} ${pad("median", 7)} ${pad("max", 7)} ${pad("kind", 10)} matched to`);
const heldRows = [...held.entries()].map(([id, list]) => {
  const sims = list.map((l) => l.sim).sort((a, b) => a - b);
  const tally = new Map();
  for (const l of list) tally.set(l.wrong, (tally.get(l.wrong) ?? 0) + 1);
  const wrong = [...tally.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return { id, n: list.length, median: sims[Math.floor(sims.length / 2)], max: sims[sims.length - 1], wrong, cross: !related(id, wrong) };
}).sort((a, b) => b.max - a.max);
for (const r of heldRows) console.log(`${pad(label(r.id), 40)} ${pad(r.n, 7)} ${pad(r.median.toFixed(3), 7)} ${pad(r.max.toFixed(3), 7)} ${pad(r.cross ? "UNRELATED" : "related", 10)} ${label(r.wrong)}`);

const allHeld = [...held.values()].flat();
console.log("\nC. floor sweep: photos of unsold products that still show a result, vs true match kept");
console.log(`${pad("floor", 7)} ${pad("junk shown", 11)} ${pad("junk unrelated", 15)} true match kept`);
const trueSims = [];
for (const q of real) {
  if (counts.get(q.itemId) < 2) continue;
  const s = search(q.vec, (r) => r === q || (r.itemId === q.itemId && r.aug && r.base === q.base)).find((x) => x.itemId === q.itemId);
  trueSims.push(s ? s.image : 0);
}
const crossOf = new Map([...held.entries()].map(([id, list]) => [id, list.map((l) => !related(id, l.wrong))]));
const flat = [];
for (const [id, list] of held) list.forEach((l, i) => flat.push({ sim: l.sim, cross: crossOf.get(id)[i] }));
for (let f = 0.7; f <= 0.951; f += 0.025) {
  const junk = flat.filter((x) => x.sim >= f);
  console.log(`${pad(f.toFixed(3), 7)} ${pad(pct(junk.length / allHeld.length), 11)} ${pad(pct(junk.filter((x) => x.cross).length / allHeld.length), 15)} ${pct(trueSims.filter((s) => s >= f).length / trueSims.length)}`);
}

const names2 = [...new Set(real.map((r) => r.itemId))];
const pairs = [];
for (let i = 0; i < names2.length; i += 1) {
  for (let j = i + 1; j < names2.length; j += 1) {
    let best = -1;
    for (const a of real) if (a.itemId === names2[i]) for (const b of real) if (b.itemId === names2[j]) best = Math.max(best, dot(a.vec, b.vec));
    pairs.push({ a: names2[i], b: names2[j], sim: best, cross: !related(names2[i], names2[j]) });
  }
}
pairs.sort((x, y) => y.sim - x.sim);
console.log("\nD. most similar product pairs by photo (highest cosine between any two photos)");
console.log(`${pad("sim", 7)} ${pad("kind", 10)} pair`);
for (const p of pairs.filter((x) => x.cross).slice(0, 12)) console.log(`${pad(p.sim.toFixed(3), 7)} ${pad("UNRELATED", 10)} ${label(p.a)}  <->  ${label(p.b)}`);
