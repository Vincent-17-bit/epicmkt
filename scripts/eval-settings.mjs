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
const list = (name, fallback) => String(arg(name, fallback)).split(",").map(Number).filter((n) => Number.isFinite(n));
const model = arg("model", MODEL);
const margin = Number(arg("margin", 0.06));
const floors = list("floors", "0.5,0.6,0.65,0.7,0.725,0.75,0.8");
const weights = list("weights", "0,0.5");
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

const rows = (await pages("item_image_embeddings", "item_id,image_path,embedding", ["item_id", "image_path"], (q) => q.eq("model", model))).map((r) => ({ itemId: r.item_id, vec: parseVector(r.embedding), ...parseAugPath(r.image_path) }));
if (!rows.length) {
  console.error(`No embeddings for model ${model}.`);
  process.exit(1);
}
const textVectors = new Map((await pages("item_text_embeddings", "item_id,embedding", ["item_id"], (q) => q.eq("model", model))).map((r) => [r.item_id, parseVector(r.embedding)]));
const names = new Map((await pages("items", "id,name", ["id"])).map((i) => [i.id, i.name]));
const real = rows.filter((r) => !r.aug);
const counts = new Map();
for (const r of real) counts.set(r.itemId, (counts.get(r.itemId) ?? 0) + 1);

const STOP = new Set(["the", "and", "with", "for", "pack", "set", "black", "white", "red", "blue", "green", "large", "small", "classic", "fresh", "assorted"]);
const words = (id) => new Set((String(names.get(id) ?? "").toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !STOP.has(w)));
const related = (a, b) => [...words(a)].some((w) => words(b).has(w));
const pct = (n) => `${(n * 100).toFixed(1)}%`;
const pad = (t, w) => (String(t).length >= w ? String(t).slice(0, w) : String(t) + " ".repeat(w - String(t).length));

function rank(query, skip, weight) {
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
  return scored.sort((a, b) => b.score - a.score);
}

const shownAt = (scored, floor) => {
  const top = scored[0]?.score ?? 0;
  return scored.filter((s) => s.image >= floor && s.score >= top - margin);
};

console.log(`settings test (${model}) margin ${margin}`);
console.log("sold = photo of a product you sell (leave-one-out). unsold = photo of a product removed from the index.\n");
console.log(`${pad("floor", 7)} ${pad("text", 5)} ${pad("sold top-1", 11)} ${pad("sold wrong", 11)} ${pad("sold none", 10)} ${pad("unsold shown", 13)} ${pad("unsold unrelated", 17)} ${pad("precision", 10)} accuracy`);

for (const weight of weights) {
  const sold = [];
  const unsold = [];
  for (const q of real) {
    if (counts.get(q.itemId) >= 2) sold.push({ id: q.itemId, scored: rank(q.vec, (r) => r === q || (r.itemId === q.itemId && r.aug && r.base === q.base), weight) });
    unsold.push({ id: q.itemId, scored: rank(q.vec, (r) => r.itemId === q.itemId, weight) });
  }
  for (const floor of floors) {
    let top1 = 0;
    let wrong = 0;
    let none = 0;
    for (const q of sold) {
      const shown = shownAt(q.scored, floor);
      if (!shown.length) none += 1;
      else if (shown[0].itemId === q.id) top1 += 1;
      else wrong += 1;
    }
    let junk = 0;
    let unrelated = 0;
    for (const q of unsold) {
      const shown = shownAt(q.scored, floor);
      if (shown.length) junk += 1;
      if (shown.some((s) => !related(q.id, s.itemId))) unrelated += 1;
    }
    const answered = top1 + wrong;
    console.log(`${pad(floor.toFixed(3), 7)} ${pad(weight.toFixed(1), 5)} ${pad(pct(top1 / sold.length), 11)} ${pad(pct(wrong / sold.length), 11)} ${pad(pct(none / sold.length), 10)} ${pad(pct(junk / unsold.length), 13)} ${pad(pct(unrelated / unsold.length), 17)} ${pad(answered ? pct(top1 / answered) : "-", 10)} ${pct((top1 + unsold.length - junk) / (sold.length + unsold.length))}`);
  }
}
console.log("\nsold top-1: right product first. sold wrong: a different product first. sold none: nothing shown.");
console.log("unsold shown: a result appeared for a product you do not sell. unsold unrelated: that result was a different kind.");
console.log("precision: of the searches that showed something, how many put the right product first.");
console.log("accuracy: right product first for sold photos, or nothing shown for unsold photos, out of all photos.");
