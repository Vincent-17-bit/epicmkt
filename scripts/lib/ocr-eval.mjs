import { boostResults, ocrTerms } from "../../shared/src/ocrMatch.js";
import { rankItems } from "./image-eval.mjs";

const pct = (n) => `${(n * 100).toFixed(1)}%`;
const pad = (text, width) => (text.length >= width ? text.slice(0, width) : text + " ".repeat(width - text.length));

export function tuneBoost({ rows, textByPath, info, boosts = [0, 0.05, 0.1, 0.15, 0.2], strong = 0.78 }) {
  const counts = new Map();
  for (const r of rows) counts.set(r.itemId, (counts.get(r.itemId) ?? 0) + 1);
  const table = boosts.map((boost) => {
    let queries = 0;
    let top1 = 0;
    let top5 = 0;
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (counts.get(row.itemId) < 2 || !textByPath.has(row.path)) continue;
      let ranked = rankItems(row.vec, rows, i).map((r) => ({ id: r.itemId, similarity: r.score, name: info.get(r.itemId)?.name, brand: info.get(r.itemId)?.brand }));
      if (ranked.length && ranked[0].similarity < strong) ranked = boostResults(ranked, ocrTerms(textByPath.get(row.path)), boost);
      const at = ranked.findIndex((r) => r.id === row.itemId);
      queries += 1;
      if (at === 0) top1 += 1;
      if (at !== -1 && at < 5) top5 += 1;
    }
    return { boost, queries, top1: queries ? top1 / queries : 0, top5: queries ? top5 / queries : 0 };
  });
  const base = table.find((r) => r.boost === 0) ?? table[0];
  let best = base;
  for (const row of table) if (row.top1 > best.top1 || (row.top1 === best.top1 && row.top5 > best.top5)) best = row;
  const better = best.top1 > base.top1 || (best.top1 === base.top1 && best.top5 > base.top5);
  return { table, recommended: better ? best.boost : 0, baseline: { top1: base.top1, top5: base.top5 } };
}

export function formatBoost(tuning) {
  const lines = ["packaging text boost", `${pad("boost", 8)} ${pad("queries", 9)} ${pad("top-1", 8)} top-5`];
  for (const r of tuning.table) lines.push(`${pad(r.boost.toFixed(2), 8)} ${pad(String(r.queries), 9)} ${pad(pct(r.top1), 8)} ${pct(r.top5)}`);
  lines.push(tuning.recommended > 0 ? `text reading helps: keep OCR_BOOST=${tuning.recommended}` : "text reading does not help: remove OCR (boost 0)");
  return lines.join("\n");
}
