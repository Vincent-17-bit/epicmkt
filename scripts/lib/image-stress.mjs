import { normalize, rankItems } from "./image-eval.mjs";
import { DEGRADATIONS, degrade } from "./image-degrade.mjs";

export function pickSample(rows, limit) {
  const counts = new Map();
  for (const r of rows) counts.set(r.itemId, (counts.get(r.itemId) ?? 0) + 1);
  const eligible = rows.map((r, index) => ({ index, itemId: r.itemId, path: r.path })).filter((r) => counts.get(r.itemId) >= 2);
  if (!limit || eligible.length <= limit) return eligible;
  const step = eligible.length / limit;
  return Array.from({ length: limit }, (_, i) => eligible[Math.floor(i * step)]);
}

export async function stressEval({ rows, photos, embed, names = Object.keys(DEGRADATIONS), topK = 5 }) {
  const out = [];
  for (const name of names) {
    let top1 = 0;
    let top5 = 0;
    let total = 0;
    for (const photo of photos) {
      const vec = normalize(await embed(await degrade(photo.buffer, name)));
      const ranked = rankItems(vec, rows, photo.index);
      const at = ranked.findIndex((r) => r.itemId === photo.itemId);
      total += 1;
      if (at === 0) top1 += 1;
      if (at !== -1 && at < topK) top5 += 1;
    }
    out.push({ name, queries: total, top1: total ? top1 / total : 0, top5: total ? top5 / total : 0 });
  }
  return out;
}

export function formatStress(table) {
  const base = table.find((r) => r.name === "clean");
  const pct = (n) => `${(n * 100).toFixed(1)}%`;
  const pad = (text, width) => text.padEnd(width);
  const lines = ["stress test (photos degraded before searching)", `${pad("degradation", 13)} ${pad("queries", 8)} ${pad("top-1", 8)} ${pad("top-5", 8)} vs clean top-1`];
  for (const r of table) {
    const delta = base && r !== base ? `${((r.top1 - base.top1) * 100).toFixed(1)} pts` : "";
    lines.push(`${pad(r.name, 13)} ${pad(String(r.queries), 8)} ${pad(pct(r.top1), 8)} ${pad(pct(r.top5), 8)} ${delta}`);
  }
  return lines.join("\n");
}
