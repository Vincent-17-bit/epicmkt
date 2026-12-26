import { listedOnly } from "@epicmkt/shared";

export const PAGE_SIZE = 24;

export const productCountOf = (business) =>
  Number.isInteger(business?.productCount) && business.productCount >= 0 ? business.productCount : listedOnly(business?.services).length;

export const productsLabel = (n) => `${n} ${n === 1 ? "product" : "products"}`;

const DAY = 86400000;
export const NEW_DAYS = 14;
const ROW_SIZE = 6;
const ROW_MIN = 3;
// A store with only a couple of viewed products still shows them: Popular is about what shoppers open, not about how many.
const POPULAR_MIN = 2;

export const SORTS = [
  { value: "relevance", label: "Relevance" },
  { value: "newest", label: "Newest" },
  { value: "popular", label: "Popular" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" }
];

export const sortOptions = (searching) => (searching ? SORTS : SORTS.filter((o) => o.value !== "relevance"));

export const effectiveSort = (sort, searching) => (sort === "relevance" || sort === "" ? (searching ? "relevance" : "newest") : sort);

export const EMPTY_FILTERS = { dept: "", section: "", brands: [], offer: false, fresh: false, min: "", max: "", sort: "" };

const stamp = (svc) => {
  const t = Date.parse(svc?.createdAt);
  return Number.isFinite(t) ? t : null;
};

export const isNew = (svc, now = Date.now()) => {
  const t = stamp(svc);
  if (t === null) return false;
  const age = now - t;
  return age >= 0 && age <= NEW_DAYS * DAY;
};

const viewsOf = (svc) => (Number.isFinite(svc.views) && svc.views > 0 ? svc.views : 0);
const byNewest = (a, b) => (stamp(b) ?? 0) - (stamp(a) ?? 0);
const byPopular = (a, b) => viewsOf(b) - viewsOf(a) || byNewest(a, b);

export function featuredRows(services, now = Date.now()) {
  const popular = services.filter((svc) => viewsOf(svc) > 0).sort(byPopular).slice(0, ROW_SIZE);
  const fresh = services.filter((svc) => isNew(svc, now)).sort(byNewest);
  const rows = [];
  if (fresh.length >= 1) rows.push({ id: "new", title: "New arrivals", items: fresh });
  else {
    const dated = services.filter((svc) => stamp(svc) !== null);
    if (dated.length >= ROW_MIN) rows.push({ id: "latest", title: "Latest products", items: dated.sort(byNewest) });
  }
  if (popular.length >= POPULAR_MIN) rows.push({ id: "popular", title: "Popular", items: popular });
  return rows;
}

export const deptKey = (svc) => svc.departmentId ?? "other";

export const inDepartment = (services, dept) => (dept ? services.filter((svc) => deptKey(svc) === dept) : services);

const brandKey = (name) => name.trim().toLowerCase();

export function brandsOf(svc) {
  if (typeof svc?.brand !== "string") return [];
  const seen = new Set();
  const out = [];
  for (const part of svc.brand.split(/[,;|]/)) {
    const name = part.trim().replace(/\s+/g, " ");
    if (name && !seen.has(brandKey(name))) {
      seen.add(brandKey(name));
      out.push(name);
    }
  }
  return out;
}

export const tidyLabel = (text) => {
  const flat = String(text ?? "").trim().replace(/\s+/g, " ");
  return flat && flat === flat.toLowerCase() ? flat.charAt(0).toUpperCase() + flat.slice(1) : flat;
};

export function buildFacets(services, now = Date.now()) {
  const sections = [];
  const sectionCounts = {};
  const brandCounts = new Map();
  const brandNames = new Map();
  const prices = [];
  let offers = false;
  let fresh = false;
  for (const svc of services) {
    if (svc.section) {
      if (!(svc.section in sectionCounts)) sections.push(svc.section);
      sectionCounts[svc.section] = (sectionCounts[svc.section] ?? 0) + 1;
    }
    for (const name of brandsOf(svc)) {
      const key = brandKey(name);
      if (!brandNames.has(key)) brandNames.set(key, name);
      brandCounts.set(key, (brandCounts.get(key) ?? 0) + 1);
    }
    if (svc.offer) offers = true;
    if (isNew(svc, now)) fresh = true;
    if (Number.isFinite(svc.priceKes)) prices.push(svc.priceKes);
  }
  return {
    sections,
    sectionCounts,
    brands: brandCounts.size > 1 ? [...brandCounts].map(([key, count]) => ({ name: brandNames.get(key), count })).sort((a, b) => a.name.localeCompare(b.name)) : [],
    offers,
    fresh,
    price: prices.length > 1 && Math.min(...prices) !== Math.max(...prices) ? { min: Math.min(...prices), max: Math.max(...prices) } : null
  };
}

export const countActive = (f) => [f.dept, f.section, f.offer, f.fresh, f.min !== "", f.max !== ""].filter(Boolean).length + f.brands.length;

const haystack = (svc) =>
  [svc.name, svc.brand, svc.section, ...(Array.isArray(svc.tags) ? svc.tags : [])]
    .filter((v) => typeof v === "string")
    .join("\n")
    .toLowerCase();

export function searchServices(services, query) {
  const tokens = String(query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return services;
  return services.filter((svc) => {
    const text = haystack(svc);
    return tokens.every((token) => text.includes(token));
  });
}

const products = new WeakMap();
const productOf = (svc) => {
  let p = products.get(svc);
  if (!p) {
    p = { id: svc.id, name: svc.name, brand: svc.brand ?? null, section: svc.section ?? null, description: svc.description ?? "", regularPrice: Number.isFinite(svc.priceKes) ? svc.priceKes : null, availability: svc.availability, createdAt: svc.createdAt };
    products.set(svc, p);
  }
  return p;
};

// The shared search engine (about 190 kB with its word lists) is fetched after the page is up, not before it can draw. Until it
// arrives, typing in the store search uses the plain word match below (searchServices); once it is here, results are ranked.
// Call loadSearchEngine() early (the store page does, when the browser is idle) so it is ready by the time someone types.
let engine = null;
let engineLoading = null;
export function loadSearchEngine() {
  if (engine) return Promise.resolve(engine);
  engineLoading ??= import("@epicmkt/shared/search").then((m) => (engine = m), () => { engineLoading = null; return null; });
  return engineLoading;
}

const sharedRank = (services, query) => {
  if (!engine) return searchServices(services, query);
  const byId = new Map(services.map((svc) => [svc.id, svc]));
  const found = engine.searchProducts(services.map(productOf), { ...engine.EMPTY_SEARCH, q: query }, { pageSize: Math.max(1, services.length), itemsOnly: true });
  return found.items.map((p) => byId.get(p.id)).filter(Boolean);
};

export function rankServices(services, query, { rank = sharedRank } = {}) {
  if (!String(query ?? "").trim()) return services;
  try {
    const ranked = rank(services, query);
    if (Array.isArray(ranked)) return ranked;
  } catch {
    return searchServices(services, query);
  }
  return searchServices(services, query);
}

const priced = (s) => Number.isFinite(s.priceKes);

export function applyServiceFilters(services, f, { now = Date.now(), searching = false } = {}) {
  const min = f.min === "" ? null : Number(f.min);
  const max = f.max === "" ? null : Number(f.max);
  const lo = min != null && max != null ? Math.min(min, max) : min;
  const hi = min != null && max != null ? Math.max(min, max) : max;
  const wanted = new Set(f.brands.map(brandKey));
  const out = services.filter((svc) => {
    if (f.dept && deptKey(svc) !== f.dept) return false;
    if (f.section && svc.section !== f.section) return false;
    if (wanted.size && !brandsOf(svc).some((name) => wanted.has(brandKey(name)))) return false;
    if (f.offer && !svc.offer) return false;
    if (f.fresh && !isNew(svc, now)) return false;
    if (lo != null || hi != null) {
      if (!priced(svc)) return false;
      if (lo != null && svc.priceKes < lo) return false;
      if (hi != null && svc.priceKes > hi) return false;
    }
    return true;
  });
  const by = effectiveSort(f.sort, searching);
  if (by === "relevance") return out;
  if (by === "popular") return [...out].sort(byPopular);
  if (by === "price_asc" || by === "price_desc") {
    const dir = by === "price_asc" ? 1 : -1;
    return [...out].sort((a, b) => {
      if (priced(a) !== priced(b)) return priced(a) ? -1 : 1;
      return priced(a) ? (a.priceKes - b.priceKes) * dir : byNewest(a, b);
    });
  }
  return [...out].sort(byNewest);
}
