export const OCR_BOOST = 0.1;

const STOP = new Set(["the", "and", "for", "with", "from", "net", "wt", "ltd", "inc", "new", "best", "pack", "each", "size", "pure", "natural", "original", "product", "made", "use", "keep"]);
const MAX_TERMS = 12;

const fold = (text) =>
  String(text ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export function ocrTerms(text) {
  const seen = new Set();
  for (const raw of fold(text).match(/[a-z0-9]+/g) ?? []) {
    if (raw.length < 3 || /^\d+$/.test(raw) || STOP.has(raw)) continue;
    seen.add(raw);
    if (seen.size >= MAX_TERMS) break;
  }
  return [...seen];
}

export function matchesText(terms, ...fields) {
  const words = fold(fields.filter(Boolean).join(" ")).match(/[a-z0-9]+/g) ?? [];
  if (!words.length) return false;
  const joined = words.join(" ");
  return terms.some((t) => words.includes(t) || (t.length >= 5 && joined.includes(t)));
}

export function boostResults(items, terms, boost = OCR_BOOST) {
  if (!terms?.length || !(boost > 0)) return items;
  return items
    .map((item, index) => {
      const hit = matchesText(terms, item.name, item.brand);
      return { item: hit ? { ...item, similarity: Math.min(1, item.similarity + boost), boosted: true } : item, index, score: item.similarity + (hit ? boost : 0) };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((r) => r.item);
}
