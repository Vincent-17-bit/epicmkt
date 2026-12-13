import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

export const DIM = 512;
const IMAGE = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;

export function normalize(values) {
  let sum = 0;
  for (const v of values) sum += v * v;
  const norm = Math.sqrt(sum);
  if (!norm || !Number.isFinite(norm)) throw new Error("zero vector");
  return Float32Array.from(values, (v) => v / norm);
}

export function parseVector(value) {
  const list = typeof value === "string" ? JSON.parse(value) : value;
  if (!Array.isArray(list) || list.length !== DIM || list.some((v) => typeof v !== "number" || !Number.isFinite(v))) {
    throw new Error("bad vector");
  }
  return normalize(list);
}

export function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += a[i] * b[i];
  return sum;
}

export function typeProbabilities(query, vecs, scale = 100) {
  const cos = [...vecs.entries()].map(([id, vec]) => [id, dot(query, vec)]);
  if (!cos.length) return new Map();
  const top = Math.max(...cos.map(([, c]) => c));
  const odds = cos.map(([id, c]) => [id, Math.exp(scale * (c - top))]);
  const total = odds.reduce((sum, [, e]) => sum + e, 0);
  return new Map(odds.map(([id, e]) => [id, e / total]));
}

export function rankItems(query, rows, skip = -1, skipItem = null, blend = null) {
  const best = new Map();
  const skipBase = skip >= 0 ? (rows[skip]?.base ?? null) : null;
  for (let i = 0; i < rows.length; i += 1) {
    if (i === skip || rows[i].itemId === skipItem || (skipBase !== null && rows[i].base === skipBase)) continue;
    const score = dot(query, rows[i].vec);
    const prev = best.get(rows[i].itemId);
    if (prev === undefined || score > prev) best.set(rows[i].itemId, score);
  }
  const weight = blend?.weight ?? 0;
  const boost = blend?.typeBoost ?? 0;
  const probs = boost > 0 && blend.types ? typeProbabilities(query, blend.types.vecs) : null;
  return [...best.entries()]
    .map(([itemId, image]) => {
      const text = weight > 0 ? blend.text.get(itemId) : undefined;
      const base = text ? (1 - weight) * image + weight * dot(query, text) : image;
      const lift = probs ? boost * (probs.get(blend.types.typeOf.get(itemId)) ?? 0) : 0;
      return { itemId, score: Math.min(1, base + lift) };
    })
    .sort((a, b) => b.score - a.score || (a.itemId < b.itemId ? -1 : 1));
}

function outcome(itemId, source, ranked, topK) {
  const index = ranked.findIndex((r) => r.itemId === itemId);
  return {
    itemId,
    source,
    rank: index === -1 ? null : index + 1,
    score: ranked[0]?.score ?? null,
    trueScore: index === -1 ? null : ranked[index].score,
    predicted: ranked[0]?.itemId ?? null,
    top: ranked.slice(0, topK).map((r) => r.itemId)
  };
}

export function leaveOneOut(rows, { topK = 5, text = null, weight = 0, types = null, typeBoost = 0 } = {}) {
  const counts = new Map();
  for (const r of rows) if (!r.aug) counts.set(r.itemId, (counts.get(r.itemId) ?? 0) + 1);
  const results = [];
  let skipped = 0;
  for (let i = 0; i < rows.length; i += 1) {
    if (rows[i].aug) continue;
    if (counts.get(rows[i].itemId) < 2) {
      skipped += 1;
      continue;
    }
    results.push(outcome(rows[i].itemId, rows[i].path, rankItems(rows[i].vec, rows, i, null, { text, weight, types, typeBoost }), topK));
  }
  return { results, skipped };
}

export function tuneTextWeight(rows, text, weights = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]) {
  const table = weights.map((weight) => {
    const { results } = leaveOneOut(rows, { text, weight });
    return { weight, ...tally(results) };
  });
  const base = table.find((row) => row.weight === 0) ?? table[0];
  let best = base;
  for (const row of table) {
    if (row.top1 > best.top1 || (row.top1 === best.top1 && row.top5 > best.top5)) best = row;
  }
  const better = best.top1 > base.top1 || (best.top1 === base.top1 && best.top5 > base.top5);
  return { table, recommended: better ? best.weight : 0, baseline: { top1: base.top1, top5: base.top5 } };
}

export function tuneTypeBoost(rows, types, boosts = [0, 0.02, 0.05, 0.08, 0.12, 0.2]) {
  const typed = new Set(rows.filter((r) => types.typeOf.has(r.itemId)).map((r) => r.itemId)).size;
  const items = new Set(rows.map((r) => r.itemId)).size;
  const table = boosts.map((typeBoost) => {
    const { results } = leaveOneOut(rows, { types, typeBoost });
    return { typeBoost, ...tally(results) };
  });
  const base = table.find((row) => row.typeBoost === 0) ?? table[0];
  let best = base;
  for (const row of table) {
    if (row.top1 > best.top1 || (row.top1 === best.top1 && row.top5 > best.top5)) best = row;
  }
  const better = best.top1 > base.top1 || (best.top1 === base.top1 && best.top5 > base.top5);
  return { table, typed, items, recommended: better ? best.typeBoost : 0, baseline: { top1: base.top1, top5: base.top5 } };
}

export function formatTypeBoost(tuning) {
  const lines = [`product type guard (IMAGE_SEARCH_TYPE_BOOST), ${tuning.typed} of ${tuning.items} products have a type`, `${pad("boost", 8)} ${pad("top-1", 8)} top-5`];
  for (const row of tuning.table) lines.push(`${pad(row.typeBoost.toFixed(2), 8)} ${pad(pct(row.top1), 8)} ${pct(row.top5)}`);
  lines.push(tuning.recommended > 0 ? `suggested IMAGE_SEARCH_TYPE_BOOST=${tuning.recommended}` : "type guard does not help: keep IMAGE_SEARCH_TYPE_BOOST=0");
  return lines.join("\n");
}

export function bestMarginTable(rows, margins = [0.01, 0.02, 0.03, 0.05, 0.08, 0.12], { minPrecision = 0.97, text = null, weight = 0, types = null, typeBoost = 0 } = {}) {
  const counts = new Map();
  for (const r of rows) if (!r.aug) counts.set(r.itemId, (counts.get(r.itemId) ?? 0) + 1);
  const gaps = [];
  for (let i = 0; i < rows.length; i += 1) {
    if (rows[i].aug || counts.get(rows[i].itemId) < 2) continue;
    const ranked = rankItems(rows[i].vec, rows, i, null, { text, weight, types, typeBoost });
    if (ranked.length < 2) continue;
    gaps.push({ gap: ranked[0].score - ranked[1].score, hit: ranked[0].itemId === rows[i].itemId });
  }
  const table = margins.map((margin) => {
    const shown = gaps.filter((g) => g.gap >= margin);
    return { margin, coverage: rate(shown.length, gaps.length), precision: shown.length ? shown.filter((g) => g.hit).length / shown.length : 0 };
  });
  const pick = table.find((row) => row.coverage > 0 && row.precision >= minPrecision) ?? null;
  return { table, recommended: pick ? pick.margin : null, queries: gaps.length, minPrecision };
}

export function formatBestMargin(result) {
  const lines = ["best match margin (gap between first and second)", `${pad("margin", 8)} ${pad("shown", 8)} precision`];
  for (const row of result.table) lines.push(`${pad(row.margin.toFixed(2), 8)} ${pad(pct(row.coverage), 8)} ${pct(row.precision)}`);
  lines.push(result.recommended === null ? `no margin reaches ${pct(result.minPrecision)} precision: never show a single best match` : `suggested BEST_MARGIN=${result.recommended}`);
  return lines.join("\n");
}

export function variantMarginTable(rows, margins = [0.01, 0.02, 0.03, 0.04, 0.06, 0.08, 0.12], { minPrecision = 0.97 } = {}) {
  const gaps = [];
  for (let i = 0; i < rows.length; i += 1) {
    const query = rows[i];
    if (query.aug || !query.variantId) continue;
    const best = new Map();
    for (let j = 0; j < rows.length; j += 1) {
      const other = rows[j];
      if (j === i || other.itemId !== query.itemId || !other.variantId) continue;
      const score = dot(query.vec, other.vec);
      if (!(best.get(other.variantId) >= score)) best.set(other.variantId, score);
    }
    if (best.size < 2) continue;
    const [first, second] = [...best.entries()].sort((a, b) => b[1] - a[1]);
    gaps.push({ gap: first[1] - second[1], hit: first[0] === query.variantId });
  }
  const table = margins.map((margin) => {
    const shown = gaps.filter((g) => g.gap >= margin);
    return { margin, coverage: rate(shown.length, gaps.length), precision: shown.length ? shown.filter((g) => g.hit).length / shown.length : 0 };
  });
  const pick = table.find((row) => row.coverage > 0 && row.precision >= minPrecision) ?? null;
  return { table, recommended: pick ? pick.margin : null, queries: gaps.length, minPrecision };
}

export function formatVariantMargin(result) {
  if (!result.queries) return "no variant photos to tune IMAGE_SEARCH_VARIANT_MARGIN: needs items whose variants each have their own photo";
  const lines = [`variant margin (gap between closest and next variant), ${result.queries} queries`, `${pad("margin", 8)} ${pad("shown", 8)} precision`];
  for (const row of result.table) lines.push(`${pad(row.margin.toFixed(2), 8)} ${pad(pct(row.coverage), 8)} ${pct(row.precision)}`);
  lines.push(result.recommended === null ? `no margin reaches ${pct(result.minPrecision)} precision: never preselect a variant` : `suggested IMAGE_SEARCH_VARIANT_MARGIN=${result.recommended}`);
  return lines.join("\n");
}

export function formatWeights(tuning) {
  const lines = ["text weight (IMAGE_SEARCH_TEXT_WEIGHT)", `${pad("weight", 8)} ${pad("top-1", 8)} top-5`];
  for (const row of tuning.table) lines.push(`${pad(row.weight.toFixed(2), 8)} ${pad(pct(row.top1), 8)} ${pct(row.top5)}`);
  lines.push(tuning.recommended > 0 ? `suggested IMAGE_SEARCH_TEXT_WEIGHT=${tuning.recommended}` : "text does not help: keep IMAGE_SEARCH_TEXT_WEIGHT=0");
  return lines.join("\n");
}

export function leaveProductOut(rows) {
  const scores = [];
  for (const row of rows) {
    const top = rankItems(row.vec, rows, -1, row.itemId)[0];
    scores.push(top ? top.score : null);
  }
  return scores.filter((v) => v !== null);
}

export function calibrate(results, junkScores, { from = 0.5, to = 0.95, step = 0.025, maxJunk = 0.05 } = {}) {
  const table = [];
  for (let t = from; t <= to + 1e-9; t += step) {
    const floor = Math.round(t * 1000) / 1000;
    const kept = results.filter((r) => r.trueScore !== null && r.trueScore >= floor).length;
    const junk = junkScores.filter((v) => v >= floor).length;
    table.push({ floor, matchKept: rate(kept, results.length), junkShown: rate(junk, junkScores.length) });
  }
  const pick = table.find((row) => row.junkShown <= maxJunk) ?? null;
  return { table, recommended: pick ? pick.floor : null, maxJunk };
}

export function evaluateExtra(queries, rows, { topK = 5 } = {}) {
  return queries.map((q) => outcome(q.itemId, q.file, rankItems(q.vec, rows), topK));
}

const rate = (hit, total) => (total ? hit / total : 0);

function tally(list) {
  const total = list.length;
  const top1 = list.filter((r) => r.rank === 1).length;
  const top5 = list.filter((r) => r.rank !== null && r.rank <= 5).length;
  return { queries: total, top1: rate(top1, total), top5: rate(top5, total) };
}

function group(results, keyOf) {
  const map = new Map();
  for (const r of results) {
    const key = keyOf(r);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(r);
  }
  return map;
}

export function summarize(results, { names = new Map(), categories = new Map(), skipped = 0, pairLimit = 20 } = {}) {
  const products = [...group(results, (r) => r.itemId).entries()]
    .map(([itemId, list]) => ({ itemId, name: names.get(itemId) ?? null, category: categories.get(itemId) ?? null, ...tally(list) }))
    .sort((a, b) => a.top1 - b.top1 || b.queries - a.queries || (a.itemId < b.itemId ? -1 : 1));
  const byCategory = [...group(results, (r) => categories.get(r.itemId) ?? "unknown").entries()]
    .map(([category, list]) => ({ category, products: new Set(list.map((r) => r.itemId)).size, ...tally(list) }))
    .sort((a, b) => a.top1 - b.top1 || (a.category < b.category ? -1 : 1));
  const pairs = new Map();
  for (const r of results) {
    if (r.rank === 1 || r.predicted === null) continue;
    const key = `${r.itemId}|${r.predicted}`;
    pairs.set(key, (pairs.get(key) ?? 0) + 1);
  }
  const confusions = [...pairs.entries()]
    .map(([key, count]) => {
      const [from, to] = key.split("|");
      return { from, fromName: names.get(from) ?? null, to, toName: names.get(to) ?? null, count };
    })
    .sort((a, b) => b.count - a.count || (a.from < b.from ? -1 : 1))
    .slice(0, pairLimit);
  return { ...tally(results), skipped, products, categories: byCategory, confusions };
}

const pct = (n) => `${(n * 100).toFixed(1)}%`;
const label = (name, id) => (name ? `${name} (${id.slice(0, 8)})` : id);
const pad = (text, width) => (text.length >= width ? text.slice(0, width) : text + " ".repeat(width - text.length));

export function formatReport(title, summary, { rows = 15 } = {}) {
  const lines = [`${title}`, `queries ${summary.queries}   top-1 ${pct(summary.top1)}   top-5 ${pct(summary.top5)}   skipped ${summary.skipped}`];
  if (summary.categories.length) {
    lines.push("", "by category", `${pad("category", 28)} ${pad("products", 9)} ${pad("queries", 8)} ${pad("top-1", 7)} top-5`);
    for (const c of summary.categories) lines.push(`${pad(c.category, 28)} ${pad(String(c.products), 9)} ${pad(String(c.queries), 8)} ${pad(pct(c.top1), 7)} ${pct(c.top5)}`);
  }
  if (summary.products.length) {
    lines.push("", `weakest products (${Math.min(rows, summary.products.length)} of ${summary.products.length})`, `${pad("product", 44)} ${pad("queries", 8)} ${pad("top-1", 7)} top-5`);
    for (const p of summary.products.slice(0, rows)) lines.push(`${pad(label(p.name, p.itemId), 44)} ${pad(String(p.queries), 8)} ${pad(pct(p.top1), 7)} ${pct(p.top5)}`);
  }
  if (summary.confusions.length) {
    lines.push("", "most confused pairs (searched -> returned first)");
    for (const c of summary.confusions.slice(0, rows)) lines.push(`${String(c.count).padStart(3)}x  ${label(c.fromName, c.from)} -> ${label(c.toName, c.to)}`);
  }
  return lines.join("\n");
}

export function formatCalibration(cal) {
  const lines = ["similarity floor (IMAGE_SEARCH_MIN)", `${pad("floor", 7)} ${pad("true match kept", 16)} junk shown`];
  for (const row of cal.table) lines.push(`${pad(row.floor.toFixed(3), 7)} ${pad(pct(row.matchKept), 16)} ${pct(row.junkShown)}`);
  lines.push(cal.recommended === null ? `no floor keeps junk at or below ${pct(cal.maxJunk)}` : `suggested IMAGE_SEARCH_MIN=${cal.recommended.toFixed(3)} (junk at or below ${pct(cal.maxJunk)})`);
  return lines.join("\n");
}

export async function readLabelled(dir, embed) {
  const entries = await readdir(dir, { withFileTypes: true });
  const out = [];
  for (const folder of entries.filter((e) => e.isDirectory()).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const files = (await readdir(path.join(dir, folder.name))).filter((f) => IMAGE.test(f)).sort();
    for (const file of files) {
      const vector = await embed(await readFile(path.join(dir, folder.name, file)));
      out.push({ itemId: folder.name, file: `${folder.name}/${file}`, vec: normalize(vector) });
    }
  }
  return out;
}

export function junkScores(vectors, rows) {
  return vectors.map((vec) => rankItems(vec, rows)[0]?.score).filter((v) => v !== undefined);
}

export async function readJunk(dir, embed) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const out = [];
  for (const entry of entries.filter((e) => e.isFile() && IMAGE.test(e.name)).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const vector = await embed(await readFile(path.join(entry.parentPath ?? entry.path, entry.name)));
    out.push(normalize(vector));
  }
  return out;
}

export function formatJunk(scores) {
  if (!scores.length) return "no junk photos found";
  const sorted = [...scores].sort((a, b) => b - a);
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))].toFixed(3);
  return `junk photos ${sorted.length}   highest ${sorted[0].toFixed(3)}   95th pct ${at(0.05)}   median ${at(0.5)}`;
}
