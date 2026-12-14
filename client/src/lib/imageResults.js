export const UNTYPED = "other";

export function pickBest(products, { strong, margin }) {
  const [first, second] = products;
  if (!first || first.similarity < strong) return null;
  if (second && first.similarity - second.similarity < margin) return null;
  return { best: first, rest: products.slice(1) };
}

export function typeGroups(products) {
  const groups = new Map();
  for (const p of products) {
    const id = p.typeId ?? UNTYPED;
    const entry = groups.get(id) ?? { id, name: p.typeName ?? "Other", count: 0 };
    entry.count += 1;
    groups.set(id, entry);
  }
  const list = [...groups.values()].sort((a, b) => (a.id === UNTYPED) - (b.id === UNTYPED) || b.count - a.count || (a.name < b.name ? -1 : 1));
  return list.length > 1 && list.some((g) => g.id !== UNTYPED) ? list : [];
}

export function filterByType(products, id) {
  return id ? products.filter((p) => (p.typeId ?? UNTYPED) === id) : products;
}

const NOISE = new Set(["the", "and", "with", "for", "of", "in", "a", "an", "pack", "set", "pcs", "pc", "piece", "pieces"]);
const SIZES = new Set(["xs", "s", "m", "l", "xl", "xxl", "small", "medium", "large", "mini", "big", "jumbo"]);
const COLOURS = new Set(["black", "white", "red", "blue", "green", "yellow", "orange", "pink", "purple", "brown", "grey", "gray", "silver", "gold", "beige", "navy", "cream", "clear"]);

const fold = (text) =>
  String(text ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const singular = (word) => (word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word);

export function nameKey(name) {
  const out = new Set();
  for (const word of fold(name).match(/[a-z0-9]+/g) ?? []) {
    if (/\d/.test(word) || NOISE.has(word) || SIZES.has(word) || COLOURS.has(word)) continue;
    out.add(singular(word));
  }
  return out;
}

export function sameKind(best, products) {
  const key = nameKey(best.name);
  if (!key.size) return [];
  return products.filter((p) => {
    if (p.id === best.id) return false;
    const have = nameKey(p.name);
    return [...key].every((word) => have.has(word));
  });
}

export function scopeToKind(lead, found, catalog) {
  if (!catalog || !nameKey(lead.best.name).size) return lead.rest;
  const seen = new Map(found.map((p) => [p.id, p]));
  return sameKind(lead.best, catalog)
    .map((p) => seen.get(p.id) ?? { ...p, similarity: 0 })
    .sort((a, b) => b.similarity - a.similarity || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

const MATERIALS = new Set(["cotton", "leather", "wool", "silk", "linen", "denim", "steel", "plastic", "wood", "wooden", "glass", "ceramic", "metal", "rubber", "nylon", "polyester", "bamboo", "stainless"]);

function baseKey(name) {
  const out = new Set();
  for (const word of fold(name).match(/[a-z0-9]+/g) ?? []) {
    if (/\d/.test(word) || NOISE.has(word) || SIZES.has(word) || COLOURS.has(word) || MATERIALS.has(word)) continue;
    out.add(singular(word));
  }
  return out;
}

const sameSet = (a, b) => a.size === b.size && [...a].every((w) => b.has(w));
const wordsOf = (name) => (fold(name).match(/[a-z0-9]+/g) ?? []).join(" ");

export function isAmbiguous(products, { margin }) {
  const [first] = products;
  if (!first) return false;
  const base = baseKey(first.name);
  if (!base.size) return false;
  return products.slice(1).some((p) => first.similarity - p.similarity < margin * 2 && sameSet(base, baseKey(p.name)) && wordsOf(p.name) !== wordsOf(first.name));
}

export function arrange(found, { strong, margin, catalog = null }) {
  const restricted = found.filter((p) => p.restricted);
  const open = found.filter((p) => !p.restricted);
  const barred = new Set(restricted.map((p) => p.id));
  let lead = found[0] && !found[0].restricted ? pickBest(found, { strong, margin }) : null;
  if (lead && isAmbiguous(found, { margin })) lead = null;
  if (!lead) return { lead: null, open, restricted };
  const base = { best: lead.best, rest: lead.rest.filter((p) => !p.restricted) };
  const more = scopeToKind(base, found, catalog?.() ?? null).filter((p) => !barred.has(p.id));
  return { lead: base, open: more, restricted };
}
