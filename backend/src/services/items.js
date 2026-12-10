import { cleanWorksWith, lowestTier, orderStoreItems, rankRelated } from "@epicmkt/shared";
import { BUSINESS_STATUS, PLAN_FEATURES, distanceKm, isListed, isOpenAllDay, comboKey, legacyVariantsToOptions, publicOptions, rankSimilar, statusOf, getFixture, getFixtures, itemPriceBounds, productTypeById, cleanShoeConversion } from "@epicmkt/shared";
import { store } from "../store.js";
import { delay } from "../latency.js";
import { now } from "../clock.js";
import { NotFoundError, ValidationError } from "../errors.js";
import { serviceArt } from "../data/art.js";
import { defaultKind } from "../data/catalogItems.js";
import { appliesToLabel, buildPricing, liveOffersFor, liveSaleFor, liveStoreOffers, offerAvailableNow, offerChipFor, offerProducts, runSweep } from "../promotions.js";

const MAX_SPECS = 80;
const MAX_HIGHLIGHTS = 20;

const SHORT_MAX = 140;

const shorten = (text) => {
  if (text.length <= SHORT_MAX) return text;
  const cut = text.slice(0, SHORT_MAX);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:.\s]+$/, "")}…`;
};

const highlightsOf = (value) => {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const entry of value) {
    const text = typeof entry === "string" ? entry.trim() : typeof entry?.text === "string" ? entry.text.trim() : "";
    const title = typeof entry?.title === "string" ? entry.title.trim() : "";
    if (text) out.push(typeof entry === "string" ? text : { ...(title ? { title } : {}), text });
    if (out.length >= MAX_HIGHLIGHTS) break;
  }
  return out;
};

// Detail payload for one mock service: options, variants, availability matrix and size chart, the same payload public_item_options returns.
// A service with optionAxes/optionVariants uses them as written (backend/check.mjs runs them through the shared validator, so the
// validator itself stays out of the app bundle). Otherwise an old `variants`
// list becomes one "option" axis, as migration 0086 converts it, keeping the old ids so flash overrides still match.
// No options: empty arrays, an empty matrix and no chart, so such items look exactly as before.
const optionsOf = (svc) => {
  let axes = [];
  let variants = [];
  if (Array.isArray(svc.optionAxes) && svc.optionAxes.length > 0) {
    axes = svc.optionAxes;
    variants = (svc.optionVariants ?? []).map((v) => {
      const key = comboKey(axes, v.choice);
      return { price: null, salePrice: null, stock: null, status: "available", sku: null, mediaIds: [], ...v, key, id: `${svc.id}:${key}` };
    });
  } else if (Array.isArray(svc.variants) && svc.variants.length > 0) {
    const legacy = legacyVariantsToOptions(svc.variants);
    axes = legacy.axes;
    variants = legacy.variants.map((v) => ({ ...v, id: v.choice.option }));
  }
  const chart = store.sizeCharts?.find((c) => c.id === svc.sizeChartId) ?? null;
  // The seller's default combination (svc.optionDefault, like options.defaultChoice in a save) becomes the default variant's id.
  const defaultKey = svc.optionDefault && axes.length > 0 ? comboKey(axes, svc.optionDefault) : null;
  const defaultVariantId = defaultKey ? (variants.find((v) => v.key === defaultKey)?.id ?? null) : null;
  return publicOptions({
    axes, variants, chart, defaultVariantId, override: svc.sizeChartOverride ?? null, guide: svc.sizeGuide ?? null,
    item: { price: Number.isFinite(svc.priceKes) ? svc.priceKes : null, salePrice: null, showStockCount: Boolean(svc.showStockCount) }
  });
};

const toItem = (business, svc, index) => {
  const hue = business.hue ?? 210;
  const images = svc.images ?? [0, 1, 2].map((k) => ({
    id: `i${k + 1}`,
    url: k === 0 ? svc.imageUrl : serviceArt((hue + 36 * (k + 1)) % 360, svc.name),
    caption: svc.name
  }));
  const videos = svc.videos ?? [];
  // The same merged list the live API returns: photos first (a video is never the cover), then the videos.
  const media = svc.media ?? [...images.map((m) => ({ ...m, kind: "image" })), ...videos.map((m) => ({ ...m, kind: "video" }))];
  return {
    id: svc.id,
    businessId: business.id,
    businessSlug: business.slug,
    name: svc.name,
    description: svc.description ?? "",
    shortDescription: svc.shortDescription ?? shorten(svc.description ?? ""),
    brand: typeof svc.brand === "string" && svc.brand.trim() ? svc.brand.trim() : null,
    highlights: highlightsOf(svc.highlights),
    includes: svc.includes ?? [],
    terms: svc.terms ?? "",
    duration: svc.duration ?? null,
    term: svc.term ?? null,
    packSize: svc.packSize ?? null,
    imageUrl: svc.imageUrl,
    images,
    videos,
    media,
    regularPrice: Number.isFinite(svc.priceKes) ? svc.priceKes : null,
    // What regularPrice, salePrice and every other amount of this item are in (whole storage units of this currency).
    currency: business.currency ?? "KES",
    priceType: svc.priceType ?? "fixed",
    unit: svc.unit ?? null,
    ...tiersOf(svc),
    // Out of stock is not listed to customers, whatever else the item says.
    status: !isListed(svc) ? "unlisted" : (svc.status ?? "listed"),
    unlistReason: !isListed(svc) ? "out_of_stock" : (svc.unlistReason ?? null),
    kind: svc.kind ?? defaultKind(business.categoryId),
    section: svc.section ?? null,
    availability: svc.availability ?? "available",
    stockLeft: Number.isInteger(svc.stockLeft) && svc.stockLeft > 0 ? svc.stockLeft : null,
    variants: svc.variants ?? [],
    specs: (svc.specs ?? []).slice(0, MAX_SPECS),
    // Page sections the seller sets (migration 0138), the same keys the live API gives: delivery for this item (null = the shop's),
    // notes under "About this item", the 5-picture gallery and "From the brand".
    deliveryOverride: svc.deliveryOverride ?? null,
    notices: Array.isArray(svc.notices) ? svc.notices : [],
    galleryImages: Array.isArray(svc.galleryImages) ? svc.galleryImages : [],
    brandPage: svc.brandPage ?? null,
    worksWith: cleanWorksWith(svc.worksWith),
    createdAt: new Date(Date.parse(business.createdAt) + index * 60000).toISOString()
  };
};

const locate = (itemId, businessId) => {
  const pool = businessId ? store.businesses.filter((b) => b.id === businessId || b.slug === businessId) : store.businesses;
  for (const business of pool) {
    const index = business.services.findIndex((svc) => svc.id === itemId);
    if (index >= 0) return { business, item: toItem(business, business.services[index], index) };
  }
  return null;
};

const sellerCard = (business, origin) => ({
  id: business.id,
  slug: business.slug,
  name: business.name,
  categoryId: business.categoryId,
  townSlug: business.townSlug,
  logo: business.logoUrl ?? null,
  verified: business.verified,
  townName: business.area,
  currency: business.currency ?? "KES",
  country: business.country ?? "KE",
  lat: business.lat,
  lng: business.lng,
  delivery: business.delivery ?? null,
  phone: business.phone,
  whatsapp: business.whatsapp,
  isOpen: statusOf(business.hours, business.exceptions, undefined, business.timezone).isOpen,
  statusLine: statusOf(business.hours, business.exceptions, undefined, business.timezone).line,
  hours: business.hours,
  exceptions: business.exceptions ?? [],
  timezone: business.timezone,
  distanceKm: origin ? distanceKm(origin, business) : null
});

const tiersOf = (svc) => {
  const low = lowestTier(svc.priceTiers);
  return low ? { priceTiers: svc.priceTiers, priceTierMode: svc.priceTierMode === "graduated" ? "graduated" : "whole", tierFrom: low } : {};
};

const flashParts = (item, sale) => ({
  sale,
  pricing: buildPricing(item, sale),
  remainingMs: Math.max(0, Date.parse(sale.endsAt) - now())
});

const offerView = (offer, business, from = null, at = now()) => ({
  offer,
  business: sellerCard(business, from),
  remainingMs: offer.endsAt ? Math.max(0, Date.parse(offer.endsAt) - at) : null,
  appliesToLabel: appliesToLabel(offer, business),
  products: offerProducts(offer, business),
  availableNow: offerAvailableNow(offer, at, business?.timezone)
});

const offerViews = (item, business) => liveOffersFor(item, business).map((offer) => offerView(offer, business));

const originOf = (origin) =>
  origin && Number.isFinite(origin.lat) && Number.isFinite(origin.lng) ? origin : null;

export async function getServerTime() {
  runSweep();
  return { now: new Date(now()).toISOString() };
}

export async function getFlashForItem(itemId, businessId) {
  await delay();
  runSweep();
  const found = locate(itemId, businessId);
  if (!found) return null;
  const sale = liveSaleFor(found.item, found.business);
  if (!sale) return null;
  return {
    ...flashParts(found.item, sale),
    item: found.item,
    business: sellerCard(found.business, null)
  };
}

export async function getItemDetail(itemId, { businessId, origin } = {}) {
  await delay();
  runSweep();
  // Contract v1 fixtures (shared/src/contracts/fixtures): served as written, before any store lookup. The live items_detail returns product
  // types too; this mock serves the fixtures.
  const fixture = getFixture(itemId);
  if (fixture) {
    if (businessId && businessId !== fixture.detail.businessId && businessId !== fixture.detail.businessSlug) throw new NotFoundError("Item not found");
    return structuredClone(fixture.detail);
  }
  const found = locate(itemId, businessId);
  if (!found || found.item.status !== "listed" || found.business.status !== BUSINESS_STATUS.ACTIVE) {
    throw new NotFoundError("Item not found");
  }
  const { item, business } = found;
  // Detail only, like the live API: lists keep their lean shape. The new keys (options, optionVariants, optionAvailability,
  // sizeChart) sit beside the item's own `availability` status and its legacy `variants` list, which pricing is built from.
  const svcOf = business.services.find((svc) => svc.id === item.id) ?? {};
  const detail = { ...optionsOf(svcOf), ...(svcOf.customSize ? { customSize: svcOf.customSize } : {}) };
  const sale = liveSaleFor(item, business);
  return {
    ...item,
    ...detail,
    business: sellerCard(business, originOf(origin)),
    pricing: buildPricing(item, sale),
    flash: sale ? flashParts(item, sale) : null,
    offers: offerViews(item, business)
  };
}

const endMs = (offer) => (offer.endsAt ? Date.parse(offer.endsAt) : Infinity);

const OFFER_SORTS = {
  ending: (a, b) => endMs(a.offer) - endMs(b.offer),
  nearest: (a, b) => (a.business.distanceKm ?? Infinity) - (b.business.distanceKm ?? Infinity) || endMs(a.offer) - endMs(b.offer),
  newest: (a, b) => Date.parse(b.offer.createdAt) - Date.parse(a.offer.createdAt)
};

export async function getOffers({ businessId, itemId, categoryId = null, town = null, sort = "ending", limit = 20, offset = 0, origin = null } = {}) {
  await delay();
  runSweep();
  const at = now();
  if (!businessId) {
    const from = originOf(origin);
    const rows = [];
    for (const business of store.businesses) {
      if (business.status !== BUSINESS_STATUS.ACTIVE) continue;
      if (categoryId && business.categoryId !== categoryId) continue;
      if (town && business.townSlug !== town) continue;
      for (const offer of liveStoreOffers(business, at)) rows.push(offerView(offer, business, from, at));
    }
    rows.sort(OFFER_SORTS[sort] ?? OFFER_SORTS.ending);
    return { items: rows.slice(offset, offset + limit), total: rows.length, serverNow: new Date(at).toISOString() };
  }
  const business = store.businesses.find((b) => b.id === businessId || b.slug === businessId);
  if (!business || business.status !== BUSINESS_STATUS.ACTIVE) return { items: [], total: 0, serverNow: new Date(at).toISOString() };
  const found = itemId ? locate(itemId, business.id) : null;
  const views = found ? offerViews(found.item, business) : liveStoreOffers(business, at).map((offer) => offerView(offer, business, null, at));
  return { items: views.slice(0, limit), total: views.length, serverNow: new Date(at).toISOString() };
}

export async function getOfferFacets() {
  await delay();
  runSweep();
  const at = now();
  const categories = new Map();
  const towns = new Map();
  let total = 0;
  for (const business of store.businesses) {
    if (business.status !== BUSINESS_STATUS.ACTIVE) continue;
    const live = liveStoreOffers(business, at).length;
    if (!live) continue;
    total += live;
    categories.set(business.categoryId, (categories.get(business.categoryId) ?? 0) + live);
    const entry = towns.get(business.townSlug) ?? { slug: business.townSlug, name: business.area, count: 0 };
    entry.count += live;
    towns.set(business.townSlug, entry);
  }
  return {
    total,
    categories: [...categories].map(([id, count]) => ({ id, count })),
    towns: [...towns.values()].sort((a, b) => a.name.localeCompare(b.name))
  };
}

export async function getStoreSelective(businessId, { excludeItemId, limit = 12, seed = null } = {}) {
  await delay();
  runSweep();
  const business = store.businesses.find((b) => b.id === businessId || b.slug === businessId);
  if (!business || business.status !== BUSINESS_STATUS.ACTIVE) return [];
  const all = business.services.map((svc, index) => toItem(business, svc, index));
  const current = all.find((item) => item.id === excludeItemId);
  const rows = all
    .filter((item) => item.id !== excludeItemId && item.status === "listed")
    .map((item) => {
      const sale = liveSaleFor(item, business);
      return {
        ...item,
        pricing: buildPricing(item, sale),
        flash: sale ? flashParts(item, sale) : null,
        offer: offerChipFor(item, business)
      };
    });
  return orderStoreItems(current ?? null, rows, { seed }).slice(0, limit);
}

// Items of the same kind as this one (head noun, not store category) from any other store: a bread finds breads and loaves, never a
// cake. Listed items of active stores only; the relevance gate and the ranking live in @epicmkt/shared so the live adapter orders them
// identically. Anything that goes wrong, or a request that was aborted, returns [].
export async function getSimilarItems(itemId, { limit = 12, origin = null, seed: visit = null, signal = null } = {}) {
  await delay();
  if (signal?.aborted) return [];
  runSweep();
  try {
    const found = locate(itemId);
    if (!found || found.business.status !== BUSINESS_STATUS.ACTIVE) return [];
    const { business: base, item: seed } = found;
    const from = originOf(origin);
    const shape = (business, item) => {
      const sale = liveSaleFor(item, business);
      const pricing = buildPricing(item, sale);
      return { item, business, pricing, sale, price: pricing?.salePrice ?? item.regularPrice };
    };
    const current = shape(base, seed);
    const pool = [];
    for (const business of store.businesses) {
      if (business.id === base.id || business.status !== BUSINESS_STATUS.ACTIVE) continue;
      business.services.forEach((svc, index) => {
        const item = toItem(business, svc, index);
        if (item.status === "listed") pool.push(shape(business, item));
      });
    }
    const point = (row) => ({ lat: row.business.lat, lng: row.business.lng });
    const ranked = rankSimilar({
      current: { id: seed.id, businessId: base.id, categoryId: base.categoryId, name: seed.name, brand: seed.brand, section: seed.section, price: current.price, tags: base.tags, ...point(current) },
      candidates: pool.map((row) => ({
        id: row.item.id,
        businessId: row.business.id,
        featured: PLAN_FEATURES[row.business.plan]?.featured === true,
        categoryId: row.business.categoryId,
        name: row.item.name,
        brand: row.item.brand,
        section: row.item.section,
        price: row.price,
        tags: row.business.tags,
        createdAt: row.item.createdAt,
        ...point(row),
        row
      })),
      origin: from,
      limit,
      seed: visit
    });
    return ranked.map(({ row }) => ({
      ...row.item,
      pricing: row.pricing,
      flash: row.sale ? flashParts(row.item, row.sale) : null,
      offer: offerChipFor(row.item, row.business),
      business: { ...sellerCard(row.business, from), featured: PLAN_FEATURES[row.business.plan]?.featured === true }
    }));
  } catch {
    return [];
  }
}

function priceRangeOf(detail) {
  const b = itemPriceBounds({ ...detail, offers: [] }, now());
  return { priceMin: b?.min ?? null, priceMax: b?.max ?? null };
}

// The fixtures carry no departmentId on their product type, so it is null here (the live list fills it).
const withListFields = (card, detail) => {
  const range = priceRangeOf(detail);
  return {
    ...card,
    ...range,
    hasPriceRange: range.priceMin !== null && range.priceMin < range.priceMax,
    hasOptions: (detail.options ?? []).length > 0,
    departmentId: productTypeById(detail.productType)?.departmentId ?? null,
    productTypeId: detail.productType ?? null,
    has3d: false
  };
};

const LIST_SORTS = {
  price_asc: (a, b) => (a.priceMin ?? Infinity) - (b.priceMin ?? Infinity),
  price_desc: (a, b) => (b.priceMin ?? -Infinity) - (a.priceMin ?? -Infinity)
};

// Contract v1 list: the lean ItemListCard rows of the fixtures, optionally one product type, paged. The live list
// returns the same rows; the real mock products stay on getAllProducts (their business block has a different shape).
export async function getItemList({ productType = null, businessId = null, minPrice = null, maxPrice = null, sort = null, limit = 24, offset = 0 } = {}) {
  await delay();
  runSweep();
  const rows = getFixtures()
    .filter((f) => (productType ? f.productType === productType : true))
    .filter((f) => (businessId ? f.card.businessId === businessId || f.card.businessSlug === businessId : true))
    .map((f) => withListFields(f.card, f.detail))
    .filter((c) => (minPrice === null || (c.priceMin !== null && c.priceMin >= minPrice)) && (maxPrice === null || (c.priceMin !== null && c.priceMin <= maxPrice)));
  if (LIST_SORTS[sort]) rows.sort(LIST_SORTS[sort]);
  return { items: structuredClone(rows.slice(offset, offset + limit)), total: rows.length };
}

// Contract v1 related items: for a fixture, the other fixtures of the same product group (a bulb finds strip lights); for any other
// item, the same-kind ranking getSimilarItems already does. Anything that goes wrong, or an aborted request, returns [].
export async function getRelatedItems(itemId, { limit = 12, origin = null, signal = null } = {}) {
  const fixture = getFixture(itemId);
  if (!fixture) return getSimilarItems(itemId, { limit, origin, signal });
  await delay();
  if (signal?.aborted) return [];
  const group = productTypeById(fixture.productType)?.group;
  if (!group) return [];
  const rows = getFixtures()
    .filter((f) => f.id !== itemId && productTypeById(f.productType)?.group === group)
    .map((f) => withListFields(f.card, f.detail));
  return structuredClone(rows.slice(0, limit));
}

// Every listed product of every active store, for the home page. Filtering, sorting and paging happen in the client.
export async function getAllProducts() {
  await delay();
  runSweep();
  const rows = [];
  for (const business of store.businesses) {
    if (business.status !== BUSINESS_STATUS.ACTIVE) continue;
    business.services.forEach((svc, index) => {
      const item = toItem(business, svc, index);
      if (item.status !== "listed") return;
      const sale = liveSaleFor(item, business);
      rows.push({
        ...item,
        ...optionSummary(svc),
        pricing: buildPricing(item, sale),
        flash: sale ? flashParts(item, sale) : null,
        offer: offerChipFor(item, business),
        business: {
          id: business.id,
          slug: business.slug,
          name: business.name,
          verified: Boolean(business.verified),
          featured: PLAN_FEATURES[business.plan]?.featured === true,
          categoryId: business.categoryId,
          town: business.area ?? "",
          county: business.county ?? "",
          isOpen: statusOf(business.hours, business.exceptions, undefined, business.timezone).isOpen,
          open24: isOpenAllDay(business.hours ?? {}),
          statusLine: statusOf(business.hours, business.exceptions, undefined, business.timezone).line,
          ...(business.delivery ? { delivery: business.delivery } : {})
        }
      });
    });
  }
  return rows;
}

// What a list card and the product search need to know about an item's options, without the whole options payload: the price
// range over what can be bought, the colour swatches (each with the photo it jumps to), how many combinations are on sale, and
// every option value's label (so a search filter can match "Blue" or "55 inch"). Items without options get nothing at all, so
// their rows are exactly as before.
function optionSummary(svc) {
  const axes = Array.isArray(svc.optionAxes) ? svc.optionAxes : [];
  if (axes.length === 0) return {};
  const sellable = (svc.optionVariants ?? []).filter((v) => v.status !== "unavailable" && v.status !== "out_of_stock" && v.stock !== 0);
  const prices = sellable.map((v) => (Number.isFinite(v.salePrice) ? v.salePrice : v.price)).filter(Number.isFinite);
  const colour = axes.find((a) => a.display === "swatch" || /^colou?r$/i.test(a.key));
  const images = svc.images ?? [];
  return {
    hasOptions: true,
    optionCount: sellable.length,
    ...(prices.length && Math.min(...prices) < Math.max(...prices) ? { priceRange: { min: Math.min(...prices), max: Math.max(...prices) } } : {}),
    ...(colour
      ? { swatches: colour.values.map((v) => ({ id: v.id, label: v.label, color: v.color ?? null, imageUrl: images.find((m) => m.id === v.mediaId)?.url ?? null })) }
      : {}),
    optionValues: axes.flatMap((a) => a.values.map((v) => `${a.label}: ${v.label}`))
  };
}

// A random window of each store's listed products, for the home page's featured cards. The caller picks from it, so a
// store with a thousand products costs the same as one with ten. Returns { [businessId]: { items, total } }.
export async function getStoreShowcase(businessIds = [], { pool = 24, rng = Math.random } = {}) {
  await delay();
  runSweep();
  const out = {};
  for (const ref of new Set(businessIds)) {
    const business = store.businesses.find((b) => b.id === ref || b.slug === ref);
    if (!business || business.status !== BUSINESS_STATUS.ACTIVE) continue;
    const listed = business.services
      .map((svc, index) => toItem(business, svc, index))
      .filter((item) => item.status === "listed")
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    const start = listed.length > pool ? Math.floor(rng() * (listed.length - pool + 1)) : 0;
    const items = listed.slice(start, start + pool).map((item) => {
      const sale = liveSaleFor(item, business);
      return { ...item, pricing: buildPricing(item, sale), flash: sale ? flashParts(item, sale) : null };
    });
    out[business.id] = { items, total: listed.length };
  }
  return out;
}

const HOUR_MS = 3600000;
const WINDOWS = { "1h": HOUR_MS, "24h": 24 * HOUR_MS };

const SALE_SORTS = {
  ending: (a, b) => Date.parse(a.sale.endsAt) - Date.parse(b.sale.endsAt),
  discount: (a, b) => b.pricing.discountPercent - a.pricing.discountPercent || Date.parse(a.sale.endsAt) - Date.parse(b.sale.endsAt),
  nearest: (a, b) => (a.business.distanceKm ?? Infinity) - (b.business.distanceKm ?? Infinity) || Date.parse(a.sale.endsAt) - Date.parse(b.sale.endsAt),
  newest: (a, b) => Date.parse(b.sale.startsAt) - Date.parse(a.sale.startsAt)
};

export async function getFlashSales({
  businessId = null,
  categoryId = null,
  town = null,
  endsWithin = null,
  openNow = false,
  minPrice = null,
  maxPrice = null,
  sort = "ending",
  limit = 12,
  offset = 0,
  origin = null
} = {}) {
  await delay();
  runSweep();
  const at = now();
  const from = originOf(origin);
  const window = WINDOWS[endsWithin] ?? null;
  const rows = [];
  for (const business of store.businesses) {
    if (business.status !== BUSINESS_STATUS.ACTIVE) continue;
    if (businessId && business.id !== businessId && business.slug !== businessId) continue;
    if (categoryId && business.categoryId !== categoryId) continue;
    if (town && business.townSlug !== town) continue;
    if (openNow && !statusOf(business.hours, business.exceptions, undefined, business.timezone).isOpen) continue;
    business.services.forEach((svc, index) => {
      if (svc.status === "unlisted") return;
      const item = toItem(business, svc, index);
      const sale = liveSaleFor(item, business, at);
      if (!sale) return;
      const pricing = buildPricing(item, sale);
      if (!pricing) return;
      if (window && Date.parse(sale.endsAt) - at > window) return;
      if (Number.isFinite(minPrice) && pricing.salePrice < minPrice) return;
      if (Number.isFinite(maxPrice) && pricing.salePrice > maxPrice) return;
      rows.push({ sale, item, pricing, business: sellerCard(business, from), remainingMs: Math.max(0, Date.parse(sale.endsAt) - at) });
    });
  }
  rows.sort(SALE_SORTS[sort] ?? SALE_SORTS.ending);
  return {
    items: rows.slice(offset, offset + limit),
    total: rows.length,
    serverNow: new Date(at).toISOString()
  };
}

export async function getFlashFacets() {
  await delay();
  runSweep();
  const at = now();
  const categories = new Map();
  const towns = new Map();
  let total = 0;
  for (const business of store.businesses) {
    if (business.status !== BUSINESS_STATUS.ACTIVE) continue;
    const live = business.services.filter((svc) => svc.status !== "unlisted" && liveSaleFor({ id: svc.id, status: svc.status ?? "listed" }, business, at)).length;
    if (!live) continue;
    total += live;
    categories.set(business.categoryId, (categories.get(business.categoryId) ?? 0) + live);
    const town = towns.get(business.townSlug) ?? { slug: business.townSlug, name: business.area, count: 0 };
    town.count += live;
    towns.set(business.townSlug, town);
  }
  return {
    total,
    categories: [...categories].map(([id, count]) => ({ id, count })),
    towns: [...towns.values()].sort((a, b) => a.name.localeCompare(b.name))
  };
}

// The active size charts, as the public_size_charts view returns them (sellers pick one for an item).
export async function listSizeCharts() {
  await delay();
  return (store.sizeCharts ?? []).filter((c) => c.active !== false).map(({ id, name, category, unit, columns, rows }) => ({ id, name, category: category ?? null, unit, columns, rows }));
}

// ---- A05: charts by product type and the shoe conversion chart (mirror the database functions) ----

// size_charts_for_type(type, category): the type's one chart (product_types.size_chart_id); when the type has none, the category's charts that no type uses.
export async function getSizeChartsForType(typeId = null, category = null) {
  await delay();
  const active = (store.sizeCharts ?? []).filter((c) => c.active !== false);
  const types = (c) => c.productTypeIds ?? [];
  const own = typeId ? active.find((c) => types(c).includes(typeId)) : null;
  const picked = own ? [own] : category ? active.filter((c) => c.category === category && types(c).length === 0) : [];
  return picked
    .map(({ id, name, category: cat, unit, columns, rows, productTypeIds }) => ({ id, name, category: cat ?? null, unit, columns, rows, product_type_ids: [...(productTypeIds ?? [])] }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// public_shoe_conversion: the chart (adult and kids rows) and its version.
export async function getShoeConversion() {
  await delay();
  return structuredClone(store.shoeConversion);
}

// admin_save_shoe_conversion(chart) -> the new version. Same validation as the database (cleanShoeConversion mirrors shoe_chart_valid).
export async function saveShoeConversion(chart) {
  await delay();
  const r = cleanShoeConversion(chart);
  if (!r.ok) {
    const err = new ValidationError("invalid_shoe_chart", { chart: r.errors });
    err.code = "invalid_shoe_chart";
    throw err;
  }
  store.shoeConversion = { chart: r.value, version: (store.shoeConversion?.version ?? 0) + 1 };
  return store.shoeConversion.version;
}

// "Recommended" on the item page (C19): items from any shop that go with this one, ranked by the shared rankRelated with at
// least 1 in 5 from the shop being viewed. The demo stands the search kinds in for product types and departments.
export async function getRelatedPage(itemId, { businessId = null, page = 1, pageSize = 10, seed = null, signal = null } = {}) {
  const empty = { items: [], page, pageSize, hasMore: false, total: 0 };
  await delay();
  if (signal?.aborted) return empty;
  const rows = await getAllProducts();
  // The demo shops carry no product types, so the item names decide what goes with what (the shared complement map).
  const shaped = (row) => ({ ...row, businessId: row.business?.slug ?? row.businessSlug, price: row.regularPrice });
  const self = rows.find((r) => r.id === itemId && (!businessId || [r.business?.slug, r.business?.id, r.businessSlug, r.businessId].includes(businessId)));
  if (!self) return empty;
  const result = rankRelated(shaped(self), rows.map(shaped), { relations: [], page, pageSize, seed });
  return structuredClone(result);
}
