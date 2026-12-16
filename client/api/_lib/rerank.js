export const COLOR_NAMES = ["black", "white", "grey", "red", "orange", "yellow", "green", "blue", "purple", "pink", "brown", "beige"];

export function parseColors(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((c) => typeof c === "string" && COLOR_NAMES.includes(c)))].slice(0, 3);
}

export function parseHints(value) {
  if (!value || Array.isArray(value) || typeof value !== "object") return { queryTags: [], items: [] };
  const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
  return {
    queryTags: list(value.queryTags),
    items: (Array.isArray(value.items) ? value.items : []).filter((i) => i && typeof i.id === "string").map((i) => ({ id: i.id, colors: list(i.colors), tags: list(i.tags) }))
  };
}

export function rerank(results, hints, { colors = [], colorBoost = 0, tagBoost = 0 } = {}) {
  const byId = new Map(hints.items.map((i) => [i.id, i]));
  const tags = new Set(hints.queryTags);
  return results
    .map((r) => {
      const a = byId.get(r.id);
      if (!a) return r;
      let boost = 0;
      if (colorBoost > 0 && colors.length && a.colors.some((c) => colors.includes(c))) boost += colorBoost;
      if (tagBoost > 0 && a.tags.some((t) => tags.has(t))) boost += tagBoost;
      return boost ? { ...r, similarity: Math.min(1, r.similarity + boost) } : r;
    })
    .sort((a, b) => b.similarity - a.similarity);
}
