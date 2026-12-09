import { normalizeText } from "../../../shared/src/utils.js";
import { normalizeValueKey } from "../../../shared/src/openValues.js";
import { coloursOf } from "../../../shared/src/search/search.js";
import { COLOURS } from "../../../shared/src/search/data/facetCatalog.js";
import { canConvert, currencyOf, estimate, getMoneyDisplay, toMajor } from "../../../shared/src/money/index.js";
import { matchesSizes, parseSizes, rangeCount, rangeText, sizeCounts, sizeFacets, writeSizes } from "./sizeFilters.js";

// Everything a shopper can do to narrow or reorder the home page products. Pure functions over the product list, so
// the same rules apply to demo and live data and are easy to test. The state lives in the page address (?psort=...).

// "Recommended" is the default: the blended, hourly-rotating feed of lib/feed.js (featured shops' products spread through it).
export const DEFAULT_SORT = "recommended";
export const SORTS = [
  { id: "recommended", label: "Recommended" },
  { id: "newest", label: "Newest first" },
  { id: "price_asc", label: "Price: low to high" },
  { id: "price_desc", label: "Price: high to low" },
  { id: "discount", label: "Biggest discount" },
  { id: "name", label: "Name: A to Z" }
];

export const EMPTY_FILTERS = Object.freeze({
  q: "",
  sort: DEFAULT_SORT,
  min: "",
  max: "",
  categories: [],
  towns: [],
  brands: [],
  colours: [],
  sizes: [],
  ranges: {},
  onSale: false,
  flash: false,
  verified: false,
  featured: false,
  photo: false,
  openNow: false
});

const FLAGS = { onSale: "psale", flash: "pflash", verified: "pver", featured: "pfeat", photo: "pphoto", openNow: "popen" };
// "pstock" was the old In stock toggle. Sold-out products are no longer listed at all, so it is gone; it stays in this list
// only so an old link's leftover parameter is dropped the next time the filters are written.
const KEYS = ["pq", "psort", "pmin", "pmax", "pcat", "ptown", "pbrand", "pcolour", "psize", "prange", "pstock", ...Object.values(FLAGS)];

const list = (value) => (value ? value.split(",").map((v) => v.trim()).filter(Boolean) : []);
const COLOUR_IDS = new Set(COLOURS.map((c) => c.id));
const amount = (value) => (/^\d{1,9}$/.test(value ?? "") ? value : "");

export function parseFilters(params) {
  const sort = params.get("psort");
  const filters = {
    ...EMPTY_FILTERS,
    q: (params.get("pq") ?? "").slice(0, 80),
    sort: SORTS.some((s) => s.id === sort) ? sort : DEFAULT_SORT,
    min: amount(params.get("pmin")),
    max: amount(params.get("pmax")),
    categories: list(params.get("pcat")),
    towns: list(params.get("ptown")),
    // A brand is its canonical key (A18), so "Samsung", "SAMSUNG" and "samsung" are one choice and one link.
    brands: list(params.get("pbrand")),
    // A colour is one of the shared colour families (black, blue ...): a swatch named "Midnight" counts as black.
    colours: list(params.get("pcolour")).filter((c) => COLOUR_IDS.has(c)),
    ...parseSizes(params)
  };
  for (const [name, key] of Object.entries(FLAGS)) filters[name] = params.get(key) === "1";
  return filters;
}

// Returns new search params: the page's other params are kept, ours are rewritten, defaults are left out.
export function writeFilters(params, filters) {
  const next = new URLSearchParams(params);
  for (const key of KEYS) next.delete(key);
  if (filters.q.trim()) next.set("pq", filters.q.trim());
  if (filters.sort !== DEFAULT_SORT) next.set("psort", filters.sort);
  if (filters.min !== "") next.set("pmin", filters.min);
  if (filters.max !== "") next.set("pmax", filters.max);
  if (filters.categories.length) next.set("pcat", filters.categories.join(","));
  if (filters.towns.length) next.set("ptown", filters.towns.join(","));
  if (filters.brands.length) next.set("pbrand", filters.brands.join(","));
  if (filters.colours?.length) next.set("pcolour", filters.colours.join(","));
  writeSizes(next, filters);
  for (const [name, key] of Object.entries(FLAGS)) if (filters[name]) next.set(key, "1");
  return next;
}

// How many things are narrowing the list (sorting is not narrowing).
export function countActive(filters) {
  let n = 0;
  if (filters.q.trim()) n += 1;
  if (filters.min !== "" || filters.max !== "") n += 1;
  n += filters.categories.length + filters.towns.length + filters.brands.length + (filters.colours?.length ?? 0) + (filters.sizes?.length ?? 0) + rangeCount(filters.ranges);
  for (const name of Object.keys(FLAGS)) if (filters[name]) n += 1;
  return n;
}

// The price a card is filtered and sorted by: the lowest one a buyer pays now (priceMin) when the item's combinations differ,
// else the single price. An item with no price range behaves exactly as before.
const storedPrice = (p) => (Number.isFinite(p.pricing?.priceMin) ? p.pricing.priceMin : Number.isFinite(p.pricing?.salePrice) ? p.pricing.salePrice : null);

// The same figure the card shows, in the visitor's currency and in MAJOR units (what the Min and Max boxes hold): the shop's own price
// when the currency is the same, else the estimate (so a card showing "≈ KES 6,600" is found by a filter up to 6,600, and sorting
// follows what the cards say). With no usable rate a price in another currency cannot be compared, so it is null: left out of a price
// filter and sorted last, never compared as if the numbers were in the same currency.
// `fx` is { currency, rates, now }; the browser's current display by default. The server passes its own, or none.
const price = (p, fx = getMoneyDisplay()) => {
  const stored = storedPrice(p);
  if (stored === null) return null;
  const from = currencyOf(p.pricing?.currency ?? p.currency);
  if (from === fx.currency) return toMajor(stored, from);
  if (!canConvert(fx.rates, from, fx.currency, fx.now?.() ?? Date.now())) return null;
  return estimate(stored, from, fx.currency, fx.rates)?.major ?? null;
};
const newest = (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

const SORTERS = {
  newest,
  // The blend itself happens in productQuery.pageOf (it needs the rotation hour); filtered here, a recommended list is newest first.
  recommended: newest,
  price_asc: (a, b) => (price(a) ?? Infinity) - (price(b) ?? Infinity) || newest(a, b),
  price_desc: (a, b) => (price(b) ?? -Infinity) - (price(a) ?? -Infinity) || newest(a, b),
  discount: (a, b) => (b.pricing?.discountPercent ?? 0) - (a.pricing?.discountPercent ?? 0) || newest(a, b),
  name: (a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || newest(a, b)
};

export function applyFilters(products, filters) {
  const tokens = normalizeText(filters.q).split(" ").filter(Boolean);
  let min = filters.min === "" ? null : Number(filters.min);
  let max = filters.max === "" ? null : Number(filters.max);
  if (min !== null && max !== null && min > max) [min, max] = [max, min];
  const towns = new Set(filters.towns.map(normalizeText));
  const categories = new Set(filters.categories);
  const brands = new Set(filters.brands);
  const colours = filters.colours ?? [];

  const kept = products.filter((p) => {
    const store = p.business ?? {};
    if (tokens.length) {
      // The server precomputes this once per snapshot (p.hay); the browser fallback computes it per call.
      const hay = p.hay ?? normalizeText(`${p.name} ${p.description ?? ""} ${p.section ?? ""} ${store.name ?? ""} ${store.town ?? ""}`);
      if (!tokens.every((t) => hay.includes(t))) return false;
    }
    if (min !== null || max !== null) {
      const value = price(p);
      if (value === null) return false;
      if (min !== null && value < min) return false;
      if (max !== null && value > max) return false;
    }
    if (categories.size && !categories.has(store.categoryId)) return false;
    if (towns.size && !towns.has(normalizeText(store.town))) return false;
    if (brands.size && !brands.has(normalizeValueKey(p.brand))) return false;
    if (colours.length) {
      const has = coloursOf(p);
      if (!colours.some((c) => has.has(c))) return false;
    }
    if (!matchesSizes(p, filters.sizes, filters.ranges)) return false;
    if (filters.onSale && !(p.pricing?.savings > 0)) return false;
    if (filters.flash && !p.flash) return false;
    if (filters.verified && !store.verified) return false;
    if (filters.featured && !store.featured) return false;
    if (filters.openNow && !store.isOpen) return false;
    if (filters.photo && !p.imageUrl) return false;
    return true;
  });
  return kept.sort(SORTERS[filters.sort] ?? SORTERS.newest);
}

// One brand, however it was typed: show the spelling most shops used. On a tie prefer one that is not ALL CAPITALS, then the one that
// comes first in plain character order (not locale order, so the browser and the server pick the same).
const shouting = (t) => t === t.toUpperCase() && t !== t.toLowerCase();
const commonSpelling = (spellings) =>
  [...spellings].sort((a, b) => b[1] - a[1] || shouting(a[0]) - shouting(b[0]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))[0][0];

// What is on offer to filter by, counted over the whole list so the options do not shift as filters are chosen.
export function facetsOf(products) {
  const categories = new Map();
  const towns = new Map();
  const brands = new Map();
  const colours = new Map();
  let min = Infinity;
  let max = -Infinity;
  for (const p of products) {
    const store = p.business ?? {};
    if (store.categoryId) categories.set(store.categoryId, (categories.get(store.categoryId) ?? 0) + 1);
    if (store.town) {
      const key = normalizeText(store.town);
      const entry = towns.get(key) ?? { slug: key, name: store.town, count: 0 };
      entry.count += 1;
      towns.set(key, entry);
    }
    const brandKey = normalizeValueKey(p.brand);
    if (brandKey) {
      const entry = brands.get(brandKey) ?? { slug: brandKey, name: "", count: 0, spellings: new Map() };
      entry.count += 1;
      entry.spellings.set(p.brand.trim(), (entry.spellings.get(p.brand.trim()) ?? 0) + 1);
      brands.set(brandKey, entry);
    }
    for (const c of coloursOf(p)) colours.set(c, (colours.get(c) ?? 0) + 1);
    const value = price(p);
    if (value !== null) {
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  return {
    categories: [...categories].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count),
    towns: [...towns.values()].sort((a, b) => a.name.localeCompare(b.name)),
    brands: [...brands.values()].map(({ slug, count, spellings }) => ({ slug, count, name: commonSpelling(spellings) })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    // In the shared colour order (black, white, grey ...), each with its swatch colour.
    colours: COLOURS.filter((c) => colours.get(c.id)).map((c) => ({ id: c.id, name: c.label, hex: c.hex, count: colours.get(c.id) })),
    price: Number.isFinite(min) ? { min, max } : null,
    sizes: sizeFacets(products)
  };
}

// One removable chip per active filter, for the row under the heading.
export function chipsOf(filters, { categoryName = (id) => id, townName = (slug) => slug, brandName = (slug) => slug, sizeName = (key) => key } = {}) {
  const chips = [];
  if (filters.q.trim()) chips.push({ key: "q", label: `"${filters.q.trim()}"`, clear: (f) => ({ ...f, q: "" }) });
  if (filters.min !== "" || filters.max !== "") {
    const cur = getMoneyDisplay().currency;
    const label = filters.min !== "" && filters.max !== "" ? `${cur} ${filters.min} to ${filters.max}` : filters.min !== "" ? `${cur} ${filters.min} and up` : `Up to ${cur} ${filters.max}`;
    chips.push({ key: "price", label, clear: (f) => ({ ...f, min: "", max: "" }) });
  }
  for (const id of filters.categories) chips.push({ key: `cat:${id}`, label: categoryName(id), clear: (f) => ({ ...f, categories: f.categories.filter((c) => c !== id) }) });
  for (const slug of filters.towns) chips.push({ key: `town:${slug}`, label: townName(slug), clear: (f) => ({ ...f, towns: f.towns.filter((t) => t !== slug) }) });
  for (const slug of filters.brands) chips.push({ key: `brand:${slug}`, label: brandName(slug), clear: (f) => ({ ...f, brands: f.brands.filter((b) => b !== slug) }) });
  for (const id of filters.colours ?? []) chips.push({ key: `colour:${id}`, label: COLOURS.find((c) => c.id === id)?.label ?? id, clear: (f) => ({ ...f, colours: f.colours.filter((c) => c !== id) }) });
  for (const key of filters.sizes ?? []) chips.push({ key: `size:${key}`, label: sizeName(key), clear: (f) => ({ ...f, sizes: f.sizes.filter((k) => k !== key) }) });
  for (const [scale, r] of Object.entries(filters.ranges ?? {})) {
    if ((r?.min ?? "") === "" && (r?.max ?? "") === "") continue;
    chips.push({ key: `range:${scale}`, label: rangeText(scale, r), clear: (f) => ({ ...f, ranges: Object.fromEntries(Object.entries(f.ranges).filter(([k]) => k !== scale)) }) });
  }
  const named = { onSale: "On sale", flash: "Flash sale", verified: "Verified stores", featured: "Featured stores", photo: "With photo", openNow: "Open now" };
  for (const [name, label] of Object.entries(named)) if (filters[name]) chips.push({ key: name, label, clear: (f) => ({ ...f, [name]: false }) });
  return chips;
}

// Live option counts: each option shows how many products it would leave, given every OTHER filter in force.
export function countsFor(products, filters) {
  const without = (patch) => applyFilters(products, { ...filters, ...patch });
  const tally = (rows, pick) => {
    const map = new Map();
    for (const p of rows) {
      const key = pick(p);
      if (key) map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  };
  const flags = {};
  for (const name of Object.keys(FLAGS)) flags[name] = without({ [name]: true }).length;
  return {
    categories: tally(without({ categories: [] }), (p) => p.business?.categoryId),
    towns: tally(without({ towns: [] }), (p) => normalizeText(p.business?.town)),
    brands: tally(without({ brands: [] }), (p) => normalizeValueKey(p.brand)),
    colours: (() => {
      const map = new Map();
      for (const p of without({ colours: [] })) for (const c of coloursOf(p)) map.set(c, (map.get(c) ?? 0) + 1);
      return map;
    })(),
    sizes: sizeCounts(without({ sizes: [], ranges: {} })),
    flags
  };
}
