import { normalize, rankItems } from "./image-eval.mjs";
import { DEGRADATIONS, degrade } from "./image-degrade.mjs";

export function pickSample(rows, limit) {
  const counts = new Map();
  for (const r of rows) if (!r.aug) counts.set(r.itemId, (counts.get(r.itemId) ?? 0) + 1);
  const eligible = rows.map((r, index) => ({ index, itemId: r.itemId, path: r.path, aug: r.aug })).filter((r) => !r.aug && counts.get(r.itemId) >= 2);
  if (!limit || eligible.length <= limit) return eligible;
  const step = eligible.length / limit;
  return Array.from({ length: limit }, (_, i) => eligible[Math.floor(i * step)]);
}

export async function stressEval({ rows, alt = null, photos, embed, names = Object.keys(DEGRADATIONS), topK = 5 }) {
  const out = [];
  for (const name of names) {
    const tally = { main: { top1: 0, top5: 0 }, alt: { top1: 0, top5: 0 } };
    let total = 0;
    for (const photo of photos) {
      const vec = normalize(await embed(await degrade(photo.buffer, name)));
      const hit = (set, index) => {
        const at = rankItems(vec, set, index).findIndex((r) => r.itemId === photo.itemId);
        return { one: at === 0, five: at !== -1 && at < topK };
      };
      const main = hit(rows, photo.index);
      if (main.one) tally.main.top1 += 1;
      if (main.five) tally.main.top5 += 1;
      if (alt) {
        const other = hit(alt, photo.index);
        if (other.one) tally.alt.top1 += 1;
        if (other.five) tally.alt.top5 += 1;
      }
      total += 1;
    }
    const share = (n) => (total ? n / total : 0);
    out.push({ name, queries: total, top1: share(tally.main.top1), top5: share(tally.main.top5), ...(alt ? { alt: { top1: share(tally.alt.top1), top5: share(tally.alt.top5) } } : {}) });
  }
  return out;
}

export function augmentVerdict(table) {
  const withAlt = table.filter((r) => r.alt);
  if (!withAlt.length) return { keep: false, reason: "no augmented photos in the index to compare" };
  const clean = withAlt.find((r) => r.name === "clean");
  const hard = withAlt.filter((r) => r.name !== "clean");
  const mean = (list, pick) => (list.length ? list.reduce((s, r) => s + pick(r), 0) / list.length : 0);
  const before = mean(hard, (r) => r.top1);
  const after = mean(hard, (r) => r.alt.top1);
  const cleanDrop = clean ? clean.top1 - clean.alt.top1 : 0;
  const keep = after > before + 1e-9 && cleanDrop <= 1e-9;
  return { keep, stressBefore: before, stressAfter: after, cleanBefore: clean?.top1 ?? null, cleanAfter: clean?.alt.top1 ?? null, reason: keep ? "stress top-1 improves and clean top-1 does not drop: keep --augment" : "no clear gain: leave augmentation off" };
}

export function formatStress(table) {
  const base = table.find((r) => r.name === "clean");
  const pct = (n) => `${(n * 100).toFixed(1)}%`;
  const pad = (text, width) => text.padEnd(width);
  const alt = table.some((r) => r.alt);
  const lines = ["stress test (photos degraded before searching)", `${pad("degradation", 13)} ${pad("queries", 8)} ${pad("top-1", 8)} ${pad("top-5", 8)} ${alt ? `${pad("aug top-1", 10)} ${pad("aug top-5", 10)} ` : ""}vs clean top-1`];
  for (const r of table) {
    const delta = base && r !== base ? `${((r.top1 - base.top1) * 100).toFixed(1)} pts` : "";
    lines.push(`${pad(r.name, 13)} ${pad(String(r.queries), 8)} ${pad(pct(r.top1), 8)} ${pad(pct(r.top5), 8)} ${alt ? `${pad(r.alt ? pct(r.alt.top1) : "", 10)} ${pad(r.alt ? pct(r.alt.top5) : "", 10)} ` : ""}${delta}`);
  }
  if (alt) {
    const v = augmentVerdict(table);
    lines.push(v.reason);
  }
  return lines.join("\n");
}
