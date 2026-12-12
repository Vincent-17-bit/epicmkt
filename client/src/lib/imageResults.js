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
