import {
  PLAN_FEATURES,
  dealOf,
  EVENT_TYPES,
  BUSINESS_STATUS,
  REPORT_REASONS,
  cardFacts,
  distanceKm,
  filterableFields,
  isOpenAllDay,
  isOpenLate,
  matchesFilter,
  opensOn,
  searchableText,
  statusOf,
  normalizeText,
  todayHours
} from "@epicmkt/shared";
import { store } from "../store.js";
import { delay } from "../latency.js";
import { now } from "../clock.js";
import { NotFoundError, ValidationError } from "../errors.js";
import { liveStoreOffers, offerChipFor, offerProducts, promoCountsFor, runSweep } from "../promotions.js";
import { looksLikeCoordinates, scrubPayload } from "../privacy.js";

const TOP_SEARCH_WINDOW_MS = 7 * 86400000;

const categoryOf = (id) => store.categories.find((c) => c.id === id) ?? null;

const matchesAttrs = (b, entries) => {
  const fields = categoryOf(b.categoryId)?.fields ?? [];
  return entries.every(([key, value]) => {
    const field = fields.find((f) => f.key === key);
    return field ? matchesFilter(field, b.attributes?.[key], String(value)) : false;
  });
};

const activeBusinesses = () => store.businesses.filter((b) => b.status === BUSINESS_STATUS.ACTIVE);

const originOf = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;

const fromPrice = (b) => {
  const prices = b.services.map((svc) => svc.priceKes).filter(Number.isFinite);
  return prices.length ? Math.min(...prices) : null;
};

const shuffleKey = (seed, id) => {
  let h = 2166136261;
  for (const ch of `${seed}:${id}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
};

const toSummary = (b, origin) => ({
  id: b.id,
  delivery: b.delivery ?? null,
  slug: b.slug,
  name: b.name,
  tagline: b.tagline,
  categoryId: b.categoryId,
  categoryName: categoryOf(b.categoryId)?.singular ?? "",
  categoryIcon: categoryOf(b.categoryId)?.icon ?? null,
  county: b.county,
  area: b.area,
  townSlug: b.townSlug,
  rating: b.rating,
  reviewCount: b.reviewCount,
  plan: b.plan,
  verified: b.verified,
  hue: b.hue,
  coverUrl: b.coverUrl ?? null,
  logoUrl: b.logoUrl ?? null,
  fromPriceKes: fromPrice(b),
  currency: b.currency ?? "KES",
  country: b.country ?? "KE",
  highlights: cardFacts(categoryOf(b.categoryId)?.fields, b.attributes),
  phone: b.phone,
  whatsapp: b.whatsapp,
  lat: b.lat,
  lng: b.lng,
  isOpen: statusOf(b.hours, b.exceptions, undefined, b.timezone).isOpen,
  statusLine: statusOf(b.hours, b.exceptions, undefined, b.timezone).line,
  hours: b.hours,
  exceptions: b.exceptions ?? [],
  timezone: b.timezone,
  distanceKm: origin ? distanceKm(origin, b) : null,
  promo: promoCountsFor(b)
});

const toPublic = (b, origin) => {
  const { sellerId, stats, status, createdAt, planExpiresAt, ...rest } = b;
  const at = now();
  const open = statusOf(b.hours, b.exceptions, undefined, b.timezone);
  const listed = b.services.filter((svc) => svc.status !== "unlisted");
  return {
    ...rest,
    offers: liveStoreOffers(b, at).map((offer) => dealOf(offer, offerProducts(offer, b), at, b.timezone)),
    services: listed.map((svc) => ({ ...svc, offer: offerChipFor({ id: svc.id, status: svc.status ?? "listed" }, b, at) })),
    productCount: listed.length,
    closesAt: open.closesAt,
    opensAt: open.opensAt,
    openStatus: open,
    category: categoryOf(b.categoryId),
    planFeatures: PLAN_FEATURES[b.plan],
    isOpen: open.isOpen,
    statusLine: open.line,
    todayHours: todayHours(b.hours),
    distanceKm: origin ? distanceKm(origin, b) : null
  };
};

const scoreBusiness = (b, tokens) => {
  if (!tokens.length) return 0;
  const fields = [
    [normalizeText(b.name), 5],
    [normalizeText(b.tags.join(" ")), 4],
    [normalizeText(categoryOf(b.categoryId)?.name), 3],
    [normalizeText(`${b.area} ${b.county}`), 2],
    [normalizeText(searchableText(categoryOf(b.categoryId)?.fields, b.attributes)), 2],
    [normalizeText(`${b.tagline} ${b.description}`), 1]
  ];
  let total = 0;
  for (const token of tokens) {
    let best = 0;
    for (const [text, weight] of fields) {
      if (text.includes(token)) best = Math.max(best, weight);
    }
    if (!best) return -1;
    total += best;
  }
  return total;
};

export async function getCategories() {
  await delay();
  return store.categories.map((c) => ({
    ...c,
    count: activeBusinesses().filter((b) => b.categoryId === c.id).length
  }));
}

const townList = (list) => {
  const found = new Map();
  for (const b of list) {
    const entry = found.get(b.townSlug) ?? { slug: b.townSlug, name: b.area, county: b.county, count: 0 };
    entry.count += 1;
    found.set(b.townSlug, entry);
  }
  return [...found.values()].sort((a, c) => a.name.localeCompare(c.name));
};

export async function getTowns() {
  await delay();
  return townList(activeBusinesses());
}

export async function getCounties() {
  await delay();
  return [...new Set(activeBusinesses().map((b) => b.county))].sort();
}

export async function searchBusinesses({
  query = "",
  categoryId = null,
  county = null,
  town = null,
  openNow = false,
  closedNow = false,
  open24 = false,
  openLate = false,
  openSunday = false,
  verifiedOnly = false,
  featuredOnly = false,
  flashSale = false,
  hasOffers = false,
  hasWhatsapp = false,
  newlyListed = false,
  radiusKm = null,
  minPrice = null,
  maxPrice = null,
  attrs = {},
  minRating = 0,
  sort = "relevance",
  seed = 0,
  lat,
  lng,
  page = 1,
  pageSize = 12
} = {}) {
  await delay();
  const origin = originOf(lat, lng);
  const tokens = normalizeText(query).split(" ").filter(Boolean);
  const attrEntries = Object.entries(attrs);

  const results = activeBusinesses()
    .filter((b) => !categoryId || b.categoryId === categoryId)
    .filter((b) => !county || b.county === county)
    .filter((b) => !town || b.townSlug === town)
    .filter((b) => b.rating >= minRating)
    .filter((b) => !openNow || statusOf(b.hours, b.exceptions, undefined, b.timezone).isOpen)
    .filter((b) => !closedNow || !statusOf(b.hours, b.exceptions, undefined, b.timezone).isOpen)
    .filter((b) => !open24 || isOpenAllDay(b.hours))
    .filter((b) => !openSunday || opensOn(b.hours, "sun"))
    .filter((b) => !openLate || isOpenLate(b.hours, b.exceptions, undefined, b.timezone))
    .filter((b) => !verifiedOnly || b.verified)
    .filter((b) => !featuredOnly || PLAN_FEATURES[b.plan].featured)
    .filter((b) => !flashSale || promoCountsFor(b).flash > 0)
    .filter((b) => !hasOffers || promoCountsFor(b).offers > 0)
    .filter((b) => !hasWhatsapp || Boolean(b.whatsapp))
    .filter((b) => !newlyListed || Date.parse(b.createdAt) >= Date.now() - 30 * 86400000)
    .filter((b) => matchesAttrs(b, attrEntries))
    .map((b) => ({
      b,
      score: scoreBusiness(b, tokens),
      dist: origin ? distanceKm(origin, b) : null,
      price: fromPrice(b),
      shuffle: shuffleKey(seed, b.id)
    }))
    .filter((r) => r.score >= 0)
    .filter((r) => !(origin && radiusKm) || r.dist <= radiusKm)
    .filter((r) => minPrice == null || (r.price != null && r.price >= minPrice))
    .filter((r) => maxPrice == null || (r.price != null && r.price <= maxPrice));

  const byRating = (x, y) => y.b.rating - x.b.rating || y.b.reviewCount - x.b.reviewCount;
  const byPrice = (dir) => (x, y) => {
    if (x.price == null || y.price == null) return (x.price == null) - (y.price == null);
    return dir * (x.price - y.price) || byRating(x, y);
  };
  const isPremium = (r) => PLAN_FEATURES[r.b.plan].priorityRanking;

  const comparators = {
    distance: (x, y) => (origin ? x.dist - y.dist : 0) || byRating(x, y),
    rating: byRating,
    newest: (x, y) => y.b.createdAt.localeCompare(x.b.createdAt) || byRating(x, y),
    price_asc: byPrice(1),
    price_desc: byPrice(-1),
    relevance: (x, y) => {
      const px = isPremium(x);
      if (px !== isPremium(y)) return px ? -1 : 1;
      if (px) return y.score - x.score || x.shuffle - y.shuffle;
      return y.score - x.score || (origin ? x.dist - y.dist : 0) || byRating(x, y);
    }
  };

  results.sort(comparators[sort] ?? comparators.relevance);

  const total = results.length;
  const size = Math.max(1, pageSize);
  const current = Math.max(1, page);
  const items = results
    .slice((current - 1) * size, current * size)
    .map((r) => toSummary(r.b, origin));

  return { items, total, page: current, pageSize: size, totalPages: Math.max(1, Math.ceil(total / size)) };
}

export async function getSearchFacets({ query = "", categoryId = null } = {}) {
  await delay();
  const tokens = normalizeText(query).split(" ").filter(Boolean);
  const matched = activeBusinesses()
    .filter((b) => !categoryId || b.categoryId === categoryId)
    .filter((b) => scoreBusiness(b, tokens) >= 0);

  const prices = matched.map(fromPrice).filter((n) => n != null);
  const categoryIds = new Set(matched.map((b) => b.categoryId));
  const scopedId = categoryId ?? (categoryIds.size === 1 ? [...categoryIds][0] : null);
  const category = scopedId ? categoryOf(scopedId) : null;

  return {
    towns: townList(matched),
    price: prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null,
    categoryId: scopedId,
    categoryName: category?.name ?? null,
    fields: filterableFields(category?.fields)
  };
}

export async function getSuggestions(prefix, limit = 6) {
  await delay();
  const q = normalizeText(prefix);
  if (q.length < 2) return [];
  const out = [];
  const seen = new Set();
  const push = (item) => {
    const key = `${item.type}:${item.label.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  };
  store.categories
    .filter((c) => normalizeText(c.name).includes(q))
    .forEach((c) => push({ type: "category", label: c.name, categoryId: c.id }));
  const active = activeBusinesses();
  active
    .filter((b) => normalizeText(b.name).includes(q))
    .forEach((b) => push({ type: "business", label: b.name, slug: b.slug }));
  active
    .flatMap((b) => b.tags)
    .filter((t) => normalizeText(t).includes(q))
    .forEach((t) => push({ type: "term", label: t }));
  return out.slice(0, limit);
}

export async function getBusiness(ref, { lat, lng } = {}) {
  await delay();
  runSweep();
  const business = activeBusinesses().find((b) => b.id === ref || b.slug === ref);
  if (!business) throw new NotFoundError("Business not found");
  return toPublic(business, originOf(lat, lng));
}

export async function resolveShortcode(code) {
  await delay();
  const clean = String(code ?? "").trim().toLowerCase();
  const business = activeBusinesses().find((b) => b.shortcode === clean);
  if (!business) throw new NotFoundError("Business not found");
  return { slug: business.slug };
}

export async function reportBusiness({ businessId, itemId = null, reason, message = "", contact = "" } = {}) {
  await delay();
  const fields = {};
  const business = store.businesses.find((b) => b.id === businessId || b.slug === businessId);
  if (!business) throw new NotFoundError("Business not found");
  // An item report must name an item this business lists and a visitor can see, like the live function; anything else is "not found".
  if (itemId != null) {
    const { getItemDetail } = await import("./items.js");
    try { await getItemDetail(itemId, { businessId: business.id }); } catch { throw new NotFoundError("Item not found"); }
  }
  if (!REPORT_REASONS.some((r) => r.value === reason)) fields.reason = "Choose a reason";
  const text = String(message).trim();
  if (text.length > 500) fields.message = "Keep it under 500 characters";
  if (reason === "other" && text.length < 5) fields.message = "Tell us what is wrong";
  const reach = String(contact).trim();
  if (reach.length > 80) fields.contact = "Keep it under 80 characters";
  if (Object.keys(fields).length) throw new ValidationError("Please fix the highlighted fields", fields);
  const report = {
    id: `r_${String(store.reports.length + 1).padStart(4, "0")}`,
    businessId: business.id,
    itemId: itemId ?? null,
    reason,
    message: text,
    contact: reach,
    at: new Date().toISOString()
  };
  store.reports.push(report);
  return { ok: true, id: report.id };
}

export async function getFeaturedBusinesses({ categoryId = null, limit = 6, lat, lng, seed = null } = {}) {
  await delay();
  const origin = originOf(lat, lng);
  const byRating = (x, y) => y.rating - x.rating || y.reviewCount - x.reviewCount;
  return activeBusinesses()
    .filter((b) => PLAN_FEATURES[b.plan].featured)
    .filter((b) => !categoryId || b.categoryId === categoryId)
    .sort((x, y) => (seed == null ? byRating(x, y) : shuffleKey(seed, x.id) - shuffleKey(seed, y.id) || byRating(x, y)))
    .slice(0, limit)
    .map((b) => toSummary(b, origin));
}

export async function getNearbyBusinesses({ lat, lng, radiusKm = 10, categoryId = null, limit = 8 }) {
  await delay();
  const origin = originOf(lat, lng);
  if (!origin) return [];
  return activeBusinesses()
    .filter((b) => !categoryId || b.categoryId === categoryId)
    .map((b) => ({ b, d: distanceKm(origin, b) }))
    .filter((r) => r.d <= radiusKm)
    .sort((x, y) => x.d - y.d)
    .slice(0, limit)
    .map((r) => toSummary(r.b, origin));
}

export async function getSimilarBusinesses(ref, limit = 4) {
  await delay();
  const base = activeBusinesses().find((b) => b.id === ref || b.slug === ref);
  if (!base) throw new NotFoundError("Business not found");
  const origin = { lat: base.lat, lng: base.lng };
  return activeBusinesses()
    .filter((b) => b.id !== base.id && b.categoryId === base.categoryId)
    .map((b) => ({ b, d: distanceKm(origin, b) }))
    .sort((x, y) => (x.b.county === base.county ? 0 : 1) - (y.b.county === base.county ? 0 : 1) || x.d - y.d)
    .slice(0, limit)
    .map((r) => toSummary(r.b, null));
}

export async function getTopSearches(limit = 8) {
  await delay();
  const now = Date.now();
  const since = now - TOP_SEARCH_WINDOW_MS;
  const totals = new Map();
  const day = new Map();
  const recent = new Map();
  for (const event of store.searches) {
    if (event.at < since) continue;
    totals.set(event.term, (totals.get(event.term) ?? 0) + event.count);
    if (event.at >= now - 86400000) day.set(event.term, (day.get(event.term) ?? 0) + event.count);
    if (event.at >= now - 3 * 3600000) recent.set(event.term, (recent.get(event.term) ?? 0) + event.count);
  }
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([term, count]) => {
      const last3 = recent.get(term) ?? 0;
      return { term, count, hot: last3 >= 3 && last3 * 4 >= (day.get(term) ?? 0) };
    });
}

export async function logSearch(term) {
  if (looksLikeCoordinates(term)) return { ok: false };
  const clean = normalizeText(term);
  if (clean.length < 2 || clean.length > 60) return { ok: false };
  store.searches.push({ term: clean, count: 1, at: Date.now() });
  return { ok: true };
}

export async function logEvent(name, payload = {}) {
  if (typeof name !== "string" || !/^[a-z_]{2,40}$/.test(name)) return { ok: false };
  // The sink strips positions itself, so no call site can leak one by accident.
  store.analytics.push({ name, payload: scrubPayload(payload), at: new Date().toISOString() });
  if (store.analytics.length > 1000) store.analytics.shift();
  return { ok: true };
}

export async function logContactEvent({ businessId, type, itemId = null }) {
  if (!EVENT_TYPES.includes(type)) return { ok: false };
  const business = store.businesses.find((b) => b.id === businessId);
  if (!business) return { ok: false };
  business.stats[type] += 1;
  store.events.push({ businessId, type, itemId, at: new Date().toISOString() });
  return { ok: true };
}

// Demo twin of log_unmet_demand: one row per item and filter set for the session, never a person. Returns { ok } and nothing else.
const unmet = new Map();
export async function logUnmetDemand({ businessId, itemId, filters }) {
  const clean = {};
  for (const [k, v] of Object.entries(filters && typeof filters === "object" ? filters : {})) {
    if (!/^[a-z][a-z0-9-]{0,29}$/.test(k) || typeof v !== "string" || !v.trim() || v.length > 40) return { ok: false };
    clean[k] = v.trim().toLowerCase().replace(/\s+/g, " ");
  }
  const keys = Object.keys(clean).sort();
  if (keys.length < 1 || keys.length > 6 || !businessId || !itemId) return { ok: false };
  const key = `${businessId}|${itemId}|${keys.map((k) => `${k}=${clean[k]}`).join("|")}|${new Date().toISOString().slice(0, 10)}`;
  unmet.set(key, { businessId, itemId, filters: clean });
  return { ok: true };
}
export const unmetDemandCount = () => unmet.size;
