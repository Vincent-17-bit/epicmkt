import { withTiers } from "./tiers.js";
import { tierFromFor as lowTiers, tierFromForStore, tierFromOf } from "../tierFrom.js";
import { CUSTOM_SIZE_STORED, resolveMeasure, PLAN_FEATURES, emptyOptions, validateCustomSize, flashPrice, isListed, resolveMedia3d, variantPricing } from "@epicmkt/shared";
import { NotFoundError, getCategories } from "@epicmkt/backend";
import { supabase, loadSupabase } from "../applications/lazySupabase.js";
import { whenActive } from "../../lib/idle.js";
import { takeEarlyFlashRows, takeEarlyShopFlashRows } from "./early.js";
import { isSynced, serverNow } from "../../lib/clock.js";
import { loadSnapshot } from "./snapshot.js";
import { mediaUrl, businessOf, galleryOf, teamOf, timetableOf, cardOfBusiness, cardBusinessOf, statusCard, entryOf, flashParts, itemOf, pricingOf, cardPricing, rangeOfRow, serviceOf } from "./shape.js";
import { chipsByItem, chipsForShops, dealsForStore, viewsForItem } from "../offers/live.js";
import { customSizeInKes, deepInKes, isUsdShop, rowInKes, usdReady } from "../shopCurrency.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HOUR_MS = 3600000;
const WINDOWS = { "1h": HOUR_MS, "24h": 24 * HOUR_MS };
const MAX_ROWS = 500;

export const isLiveId = (id) => UUID.test(String(id ?? ""));

const failure = (error) => Object.assign(new Error(error?.message || "request_failed"), { name: "FlashApiError", code: error?.code ?? null });

const unwrap = ({ data, error }) => {
  if (error) throw failure(error);
  return data;
};

const loadRows = () =>
  loadSnapshot(async () => {
    // index.html already asked for the flash sales while the app was still downloading; use that answer once, if it arrived.
    const early = await takeEarlyFlashRows();
    if (early) {
      const serverAt = early.rows.length ? Date.parse(early.rows[0].server_now) : null;
      return { rows: early.rows, fetchedAt: early.receivedAt, serverAt: Number.isFinite(serverAt) ? serverAt : null };
    }
    const rows = unwrap(await supabase.from("public_flash_sales").select("*").order("ends_at", { ascending: true }).limit(MAX_ROWS)) ?? [];
    const serverAt = rows.length ? Date.parse(rows[0].server_now) : null;
    return { rows, fetchedAt: Date.now(), serverAt: Number.isFinite(serverAt) ? serverAt : null };
  });

const nowOf = (snap) => (isSynced() || snap.serverAt === null ? serverNow() : snap.serverAt + (Date.now() - snap.fetchedAt));

const liveEntries = async (origin = null) => {
  await usdReady();
  const snap = await loadRows();
  const now = nowOf(snap);
  return {
    now,
    entries: snap.rows.filter((row) => Date.parse(row.ends_at) > now).map((row) => entryOf(row, { origin, now }))
  };
};

const shopEntries = async (businessId, origin = null, slug = null) => {
  await usdReady();
  // The page asked for this store's sales while it was still loading (see early.js); use that answer once if it is this store's.
  const early = await takeEarlyShopFlashRows(slug);
  const usable = early && early.rows.every((row) => row.business_id === businessId) ? early : null;
  const rows = usable ? usable.rows : unwrap(await supabase.from("public_flash_sales").select("*").eq("business_id", businessId).order("ends_at", { ascending: true }).limit(MAX_ROWS)) ?? [];
  const serverAt = rows.length ? Date.parse(rows[0].server_now) : null;
  const snap = { rows, fetchedAt: usable ? usable.receivedAt : Date.now(), serverAt: Number.isFinite(serverAt) ? serverAt : null };
  const now = nowOf(snap);
  return { now, entries: rows.filter((row) => Date.parse(row.ends_at) > now).map((row) => entryOf(row, { origin, now })) };
};

/**
 * The running sales for just these items (the Saved list), however many shops they are from: { now, entries }. The all-shops read
 * above is up to 500 rows of a view that joins items, shops and variant prices, and a saved list needs a handful of them.
 * Filtered by item_id (indexed), in chunks of 100 ids read side by side. Entries come back in the same order as the all-shops read
 * (ending soonest first), so a caller that keeps the last sale per item keeps the same one.
 */
const flashForItems = async (itemIds, origin = null) => {
  await usdReady();
  const ids = [...new Set(itemIds)].filter(Boolean);
  const parts = Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, (i + 1) * 100));
  const batches = await Promise.all(parts.map(async (part) => unwrap(await supabase.from("public_flash_sales").select("*").in("item_id", part).order("ends_at", { ascending: true }).limit(MAX_ROWS)) ?? []));
  const rows = batches.flat().sort((a, b) => Date.parse(a.ends_at) - Date.parse(b.ends_at));
  const serverAt = rows.length ? Date.parse(rows[0].server_now) : null;
  const snap = { rows, fetchedAt: Date.now(), serverAt: Number.isFinite(serverAt) ? serverAt : null };
  const now = nowOf(snap);
  return { now, entries: rows.filter((row) => Date.parse(row.ends_at) > now).map((row) => entryOf(row, { origin, now })) };
};

const endMs = (entry) => Date.parse(entry.sale.endsAt);

const SORTS = {
  ending: (a, b) => endMs(a) - endMs(b),
  discount: (a, b) => b.pricing.discountPercent - a.pricing.discountPercent || endMs(a) - endMs(b),
  nearest: (a, b) => (a.business.distanceKm ?? Infinity) - (b.business.distanceKm ?? Infinity) || endMs(a) - endMs(b),
  newest: (a, b) => Date.parse(b.sale.startsAt) - Date.parse(a.sale.startsAt)
};

export async function getServerTime() {
  const data = unwrap(await supabase.rpc("get_server_time"));
  return { now: new Date(data).toISOString() };
}

export async function list({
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
  origin = null,
  businessSlug = null
} = {}) {
  const { now, entries } = isLiveId(businessId) ? await shopEntries(businessId, origin, businessSlug) : await liveEntries(origin);
  const window = WINDOWS[endsWithin] ?? null;
  const rows = entries.filter((entry) => {
    if (businessId && entry.business.id !== businessId && entry.business.slug !== businessId) return false;
    if (categoryId && entry.business.categoryId !== categoryId) return false;
    if (town && entry.business.townSlug !== town) return false;
    if (openNow && !entry.business.isOpen) return false;
    if (window && endMs(entry) - now > window) return false;
    if (Number.isFinite(minPrice) && entry.pricing.salePrice < minPrice) return false;
    if (Number.isFinite(maxPrice) && entry.pricing.salePrice > maxPrice) return false;
    return true;
  });
  rows.sort(SORTS[sort] ?? SORTS.ending);
  return { items: rows.slice(offset, offset + limit), total: rows.length, serverNow: new Date(now).toISOString() };
}

export async function facets() {
  const { entries } = await liveEntries();
  const categories = new Map();
  const towns = new Map();
  for (const { business } of entries) {
    categories.set(business.categoryId, (categories.get(business.categoryId) ?? 0) + 1);
    const town = towns.get(business.townSlug) ?? { slug: business.townSlug, name: business.townName, count: 0 };
    town.count += 1;
    towns.set(business.townSlug, town);
  }
  return {
    total: entries.length,
    categories: [...categories].map(([id, count]) => ({ id, count })),
    towns: [...towns.values()].sort((a, b) => a.name.localeCompare(b.name))
  };
}

export async function getForItem(itemId, businessId) {
  const { now, entries } = await flashForItems([itemId]);
  const entry = entries.find((e) => e.item.id === itemId && (!businessId || e.business.id === businessId || e.business.slug === businessId));
  return entry ? { ...flashParts(entry, now), item: entry.item, business: entry.business } : null;
}

const columnFor = (ref) => (isLiveId(ref) ? "id" : "slug");

// One read per store at a time, shared for a few seconds: opening a product page asks for the same store from the item read, the page
// header and the breadcrumbs together, and each used to be its own request.
const shopReads = new Map();
const findBusiness = (ref) => {
  if (!ref) return Promise.resolve(null);
  const held = shopReads.get(ref);
  if (held && Date.now() - held.at < 3000) return held.promise;
  const promise = (async () => unwrap(await supabase.from("public_businesses").select("*").eq(columnFor(ref), ref).maybeSingle()))();
  const entry = { at: Date.now(), promise };
  shopReads.set(ref, entry);
  promise.then((row) => {
    // Whoever asks next by the other name (slug or id) gets this answer too.
    if (row) for (const alias of [row.id, row.slug]) if (alias && !((shopReads.get(alias)?.at ?? 0) >= entry.at)) shopReads.set(alias, entry);
  }, () => { if (shopReads.get(ref) === entry) shopReads.delete(ref); });
  return promise;
};

const CARD_COLUMNS = "id,business_id,name,description,price,price_type,unit,section,availability,stock_left,image_paths,video_paths,media,sort,created_at,price_min,price_high,has_options,option_count,department_id,brand";

const itemRow = (source, business) => {
  const row = rowInKes(source, business?.id ?? source.business_id);
  return itemOf({
    id: row.id,
    businessId: row.business_id,
    businessSlug: business.slug,
    name: row.name,
    description: row.description,
    shortDescription: row.short_description,
    brand: row.brand,
    highlights: row.highlights,
    specs: row.specs,
    includes: row.includes,
    includeMedia: row.include_media,
    delivery: row.delivery,
    notices: row.notices,
    gallery: row.gallery,
    brandPage: row.brand_page,
    worksWith: row.works_with,
    terms: row.terms,
    packSize: row.pack_size,
    variants: row.variants,
    price: row.price === null ? NaN : Number(row.price),
    hasOptions: row.has_options === true,
    optionCount: row.option_count,
    priceRange: rangeOfRow(row),
    priceType: row.price_type,
    unit: row.unit,
    measureMin: row.measure_min,
    measureStep: row.measure_step,
    localOnly: row.local_only,
    blockedCountries: row.blocked_countries,
    section: row.section,
    availability: row.availability,
    stockLeft: row.stock_left ?? null,
    imagePaths: row.image_paths,
    videoPaths: row.video_paths,
    mediaPaths: row.media,
    createdAt: row.created_at
  });
};

// The lowest quantity-tier price of each listed item (migration 0176), one call per page of cards: Map(id -> { price, minQty }). A database
// without the function, or any failure, is "no tier prices": cards keep their unit price.
const tierFromFor = (ids) => lowTiers(supabase, ids);

// Options, option variants, option availability matrix and size chart (migration 0086), in one call. These are NEW keys: the item's
// own `availability` status string and its legacy `variants` list (which pricing.variants is built from, flash included) are not
// touched. A database without the function yet (Postgres 42883, PostgREST PGRST202) has no options; any other failure throws, so an
// item that has options is never shown as if it had none. null (the item is not public) is the same as none: the row read above
// already decided that.
const optionsFor = async (itemId) => {
  const found = await supabase.rpc("public_item_options", { p_item: itemId });
  if (found.error && MISSING_FUNCTION.has(found.error.code)) return emptyOptions();
  const data = unwrap(found);
  const sound = data !== null && typeof data === "object" && !Array.isArray(data) && Array.isArray(data.options) && Array.isArray(data.optionVariants);
  return sound ? { ...emptyOptions(), ...data } : emptyOptions();
};

// An item the seller combined into another one (migration 0116): { itemId, choice, param } of the combined item, or null.
// Any failure is "no redirect": the item page then shows its own not-found state.
export async function getItemRedirect(itemId) {
  if (!isLiveId(itemId)) return null;
  const found = await supabase.rpc("public_item_redirect", { p_item: itemId });
  if (found.error) return null;
  const d = found.data;
  return d && typeof d === "object" && typeof d.itemId === "string" ? { itemId: d.itemId, choice: d.choice ?? {}, param: typeof d.param === "string" ? d.param : "" } : null;
}

// The 3D views of an item (migration 0101): { view3d, view3dByOption } with urls, or null when there is none or anything fails. A failure
// is "no 3D view": the item page is complete without it.
export async function getItemView3d(itemId) {
  if (!isLiveId(itemId)) return null;
  const found = await supabase.rpc("public_item_media3d", { p_item: itemId });
  if (found.error || !found.data) return null;
  const view = resolveMedia3d(found.data, (path) => mediaUrl(path));
  return view.view3d || Object.keys(view.view3dByOption).length ? view : null;
}

// Quantity tiers (migration 0117): { priceTiers, priceTierMode } of the item, and the tiers of the combinations that have their own, put on the
// option variants they belong to. A database without the function, or any failure, shows no tiers: the plain price is still right.
const tiersFor = async (itemId) => {
  try {
    const found = await supabase.rpc("public_item_tiers", { p_item: itemId });
    if (found.error || !found.data || typeof found.data !== "object") return null;
    return found.data;
  } catch { return null; }
};
// The quantity mode of the item's product type (units, measure or none; migration 0091). No type, or any failure, means no mode: the page
// then behaves exactly as it did before quantities, with no stepper.
const quantityOfType = (data) => {
  const mode = data?.quantity_mode;
  const x = data?.extras ?? {};
  const rule = Number(x.measureStep) > 0 ? { min: Number(x.measureMin) > 0 ? Number(x.measureMin) : Number(x.measureStep), step: Number(x.measureStep), unit: typeof x.measureUnit === "string" ? x.measureUnit : null } : null;
  return { mode: mode === "units" || mode === "measure" || mode === "none" ? mode : null, rule };
};
const typeQuantity = async (typeId) => {
  if (!typeId) return { mode: null, rule: null };
  try {
    const found = await supabase.from("product_types").select("quantity_mode,extras").eq("id", typeId).maybeSingle();
    return quantityOfType(found.error ? null : found.data);
  } catch { return { mode: null, rule: null }; }
};
// Many types in ONE request (the Saved list used to ask once per type): Map(typeId -> { mode, rule }). Any failure is "no mode" for all of
// them, exactly as the one-at-a-time read treats a failure.
const typeQuantities = async (typeIds) => {
  const ids = [...new Set(typeIds)].filter(Boolean);
  const out = new Map(ids.map((id) => [id, { mode: null, rule: null }]));
  if (!ids.length) return out;
  try {
    const found = await supabase.from("product_types").select("id,quantity_mode,extras").in("id", ids);
    if (!found.error && Array.isArray(found.data)) for (const row of found.data) out.set(row.id, quantityOfType(row));
  } catch { /* no mode for any of them */ }
  return out;
};
const quantityModeFor = async (typeId) => (await typeQuantity(typeId)).mode;
const measuredBy = (item, quantity) => {
  if (quantity.mode !== "measure" || !quantity.rule) return {};
  const { min, step, unit } = resolveMeasure({ item, type: quantity.rule });
  return { quantity: { min, step, unit } };
};
// The made-to-measure setting of a listed item (migration 0125). Anything unexpected is "not offered": the page is complete without it.
const customSizeFor = async (itemId) => {
  if (!CUSTOM_SIZE_STORED) return null;
  try {
    const found = await supabase.rpc("public_item_custom_size", { p_item: itemId });
    const cfg = found.error ? null : found.data;
    return cfg && typeof cfg === "object" && validateCustomSize(cfg).ok ? cfg : null;
  } catch { return null; }
};
export async function getItemDetail(itemId, { businessId, origin } = {}) {
  await usdReady();
  if (!isLiveId(itemId)) throw new NotFoundError("Item not found");
  // Round trip 1, all at once: the item, its store (when the caller knows the store's id or slug, which the item page always does), and
  // everything that needs only the item's id. Before, the item came first, then the store, and only then the rest.
  const knownShop = businessId ? findBusiness(businessId) : null;
  knownShop?.catch(() => {});
  const early = Promise.all([flashForItems([itemId]), optionsFor(itemId), tiersFor(itemId), customSizeFor(itemId)]);
  early.catch(() => {});
  const row = unwrap(await supabase.from("public_items").select("*").eq("id", itemId).maybeSingle());
  if (!row) throw new NotFoundError("Item not found");
  const business = knownShop ? await knownShop : unwrap(await supabase.from("public_businesses").select("*").eq("id", row.business_id).maybeSingle());
  if (!business || business.id !== row.business_id || (businessId && businessId !== business.id && businessId !== business.slug)) throw new NotFoundError("Item not found");
  const item = itemRow(row, business);
  const usd = isUsdShop(business.id);
  const card = cardOfBusiness(business, origin);
  // Round trip 2: the two that need the first answer (the item's product type, the store's offers). The rest is already on its way or here.
  const [[{ now, entries }, rawOptions, rawTiers, rawCustomSize], typeQty, offers] = await Promise.all([early, typeQuantity(row.product_type_id), viewsForItem(item.id, business.id, card)]);
  // A USD shop stores USD amounts: its option prices, quantity prices and custom-size price are read in shillings.
  const options = usd ? deepInKes(rawOptions) : rawOptions;
  const tiers = usd ? deepInKes(rawTiers) : rawTiers;
  const customSize = usd ? customSizeInKes(rawCustomSize) : rawCustomSize;
  const entry = entries.find((e) => e.item.id === itemId);
  const { discount } = entry?.sale ?? {};
  const pricing = entry
    ? { ...entry.pricing, variants: variantPricing(item.variants, (price) => flashPrice(discount.type, discount.value, price)) }
    : Number.isFinite(item.regularPrice)
      ? pricingOf(item.regularPrice, item.regularPrice, item.priceType, item.unit, item.variants)
      : null;
  return withTiers({
    ...item,
    ...options,
    ...(typeQty.mode ? { quantityMode: typeQty.mode } : {}),
    ...measuredBy(item, typeQty),
    ...(customSize ? { customSize } : {}),
    business: card,
    pricing,
    flash: entry ? flashParts(entry, now) : null,
    offers
  }, tiers);
}

export async function getStoreSelective(ref, { excludeItemId, limit = 12, seed = null } = {}) {
  const { orderStoreItems } = await import("@epicmkt/shared/related"); // only the product page needs the related-items code, so the store page does not download it
  await usdReady();
  const business = await findBusiness(ref);
  if (!business) return [];
  const rows = unwrap(await supabase.from("public_items").select(CARD_COLUMNS).eq("business_id", business.id).order("sort").order("created_at", { ascending: false })) ?? [];
  const [{ now, entries }, chips, lows] = await Promise.all([shopEntries(business.id), chipsByItem(business.id), tierFromFor(rows.map((row) => row.id))]);
  const current = rows.find((row) => row.id === excludeItemId);
  const shaped = rows
    // The view already leaves sold-out items out; this keeps an older database (before migration 0046) from showing one.
    .filter((row) => row.id !== excludeItemId && isListed(row))
    .map((row) => {
      const item = itemRow(row, business);
      const entry = entries.find((e) => e.item.id === row.id);
      const pricing = cardPricing(item, entry);
      return { ...item, pricing, ...tierFromOf(lows, row.id), flash: entry ? flashParts(entry, now) : null, offer: chips.get(row.id) ?? null };
    });
  // The closest to the item being viewed first (shared, so the demo orders the same way).
  return orderStoreItems(current ?? null, shaped, { seed }).slice(0, limit);
}

const SIMILAR_STORES = 100;
const SIMILAR_POOL = 120;
const SIMILAR_FEATURED_POOL = 60;
const SIMILAR_STORE_COLUMNS = "id,slug,name,category_id,tags,county,town,lat,lng,verification_level,plan_key,hours,exceptions,timezone";
// The card columns plus the brand (which the ranking strips from names) and the product type (the strongest evidence of what an item is).
// Never the heavy fields (specs, highlights, terms).
const SIMILAR_ITEM_COLUMNS = `${CARD_COLUMNS},product_type_id`;
// The function is not deployed yet (migration 0069 not applied): Postgres 42883, or PostgREST PGRST202.
const MISSING_FUNCTION = new Set(["PGRST202", "42883"]);
const likeEscape = (value) => value.replace(/[\\%_]/g, (c) => `\\${c}`);
const originOfPoint = (o) => (o && Number.isFinite(o.lat) && Number.isFinite(o.lng) ? { lat: o.lat, lng: o.lng } : null);
const pointOf = (b) => (Number.isFinite(b?.lat) && Number.isFinite(b?.lng) ? { lat: b.lat, lng: b.lng } : null);

// The database side of "similar", as one call (migration 0069): a full-text word match on the head-noun forms computed by the
// shared module, plus the same section, at most three items per store, only listed and public ones. It is a coarse net: the
// shared `rankSimilar` applies the real relevance gate and the order, exactly as it does for the demo backend. Returns null
// when the function is not deployed, so the caller can fall back; any other failure throws.
const similarViaRpc = async (itemId, terms, read) => {
  const found = await read(supabase.rpc("similar_item_candidates", { p_item_id: itemId, p_terms: terms, p_limit: SIMILAR_POOL }));
  if (found.error && MISSING_FUNCTION.has(found.error.code)) return null;
  return unwrap(found) ?? [];
};

// The same net built from several queries, for a database that does not have the function yet. It only ever feeds the shared
// gate, so a looser net here cannot put an unrelated product in the row; it just fetches more rows to throw away.
const similarViaQueries = async ({ seed, base, terms, section, read }) => {
  // Letters and digits only reach the filter, so a name can never alter the query. A word already covered by a shorter one
  // ("breads" by "bread") is left out: ilike matches substrings anyway.
  const words = terms.filter((term, i) => !terms.some((other, j) => j !== i && other.length < term.length && term.startsWith(other))).slice(0, 6);
  const pool = (query, size = SIMILAR_POOL) => query.neq("business_id", base.id).order("created_at", { ascending: false }).limit(size);
  // The same search twice: across every store, and again across featured stores only, so a crowded marketplace of
  // recent items from other stores cannot push the featured stores that have this item out of the pool.
  const searches = (ids) => {
    const scope = () => {
      const q = supabase.from("public_items").select(SIMILAR_ITEM_COLUMNS);
      return ids ? q.in("business_id", ids) : q;
    };
    const size = ids ? SIMILAR_FEATURED_POOL : SIMILAR_POOL;
    const out = [];
    if (section) out.push(read(pool(scope().ilike("section", likeEscape(section)), size)));
    if (words.length) out.push(read(pool(scope().or(words.map((w) => `name.ilike.%${w}%`).join(",")), size)));
    return out;
  };
  const featuredKeys = Object.keys(PLAN_FEATURES).filter((key) => PLAN_FEATURES[key]?.featured === true);
  const featuredIds = featuredKeys.length
    ? (unwrap(await read(supabase.from("public_businesses").select("id").in("plan_key", featuredKeys).neq("id", base.id).limit(SIMILAR_STORES))) ?? []).map((b) => b.id)
    : [];
  const reads = [...searches(null), ...(featuredIds.length ? searches(featuredIds) : [])];
  const out = [];
  for (const result of await Promise.all(reads)) out.push(...(unwrap(result) ?? []));
  return out;
};

// Items of the same KIND as this one from any other store: a bread finds breads and loaves, never a cake, and a store being in
// the same category is no reason to show its items. The database narrows the pool and the shared ranking decides what
// qualifies and in what order, so the demo backend and live agree. Listed and public only (the views already hide the rest).
// Throws on a failed read; the caller turns that into an empty row. `signal` cancels the reads.
export async function getSimilarItems(itemId, { limit = 12, origin = null, seed: visit = null, signal = null } = {}) {
  const { similarTerms, rankSimilar } = await import("@epicmkt/shared/similar");
  await usdReady();
  if (!isLiveId(itemId)) return [];
  // abortSignal belongs before maybeSingle() / await: it is not available on the builder maybeSingle() returns.
  const read = (query) => (signal ? query.abortSignal(signal) : query);
  const seed = unwrap(await read(supabase.from("public_items").select(SIMILAR_ITEM_COLUMNS).eq("id", itemId)).maybeSingle());
  if (!seed) return [];
  const base = unwrap(await read(supabase.from("public_businesses").select(SIMILAR_STORE_COLUMNS).eq("id", seed.business_id)).maybeSingle());
  if (!base) return [];
  const visitor = originOfPoint(origin);

  const section = typeof seed.section === "string" ? seed.section.trim() : "";
  const terms = similarTerms(seed.name, seed.brand);
  // No head noun and no section: there is nothing to match on, and no row beats a random one.
  if (!terms.length && !section) return [];
  const fetched = (await similarViaRpc(itemId, terms, read)) ?? (await similarViaQueries({ seed, base, terms, section, read }));
  const rows = new Map();
  for (const row of fetched) if (row?.id && row.id !== seed.id && row.business_id !== base.id && !rows.has(row.id)) rows.set(row.id, row);

  const stores = new Map();
  const loadStores = async (ids) => {
    const missing = ids.filter((id) => !stores.has(id)).slice(0, SIMILAR_STORES * 2);
    if (!missing.length) return;
    for (const b of unwrap(await read(supabase.from("public_businesses").select(SIMILAR_STORE_COLUMNS).in("id", missing))) ?? []) stores.set(b.id, b);
  };

  const listed = [...rows.values()].filter(isListed);
  if (!listed.length) return [];
  // The product type of each candidate is the strongest evidence of what it is, when the seller (or an admin) set one. It comes back on
  // every row (migration 0143, and the item columns of the query fallback). A database that does not have 0143 yet returns rows without it:
  // those candidates have no type here and the ranking falls back to names and sections, which still works.
  const types = new Map();
  for (const row of listed) if (row.product_type_id) types.set(row.id, row.product_type_id);
  await loadStores([...new Set(listed.map((row) => row.business_id))]);
  if (signal?.aborted) return [];
  const usable = listed.filter((row) => stores.has(row.business_id));
  if (!usable.length) return [];

  // Sale prices and offer chips are decoration: if either cannot be read the items still show at their regular price.
  let live = { now: Date.now(), entries: [] };
  let chips = new Map();
  // Only these candidates' sales and these stores' offers: not every sale and every offer in the marketplace.
  try {
    live = await flashForItems(usable.map((row) => row.id));
  } catch {
    // keep regular prices
  }
  try {
    chips = await chipsForShops(usable.map((row) => row.business_id));
  } catch {
    // no chips
  }
  const sales = new Map(live.entries.map((entry) => [entry.item.id, entry]));
  const shaped = usable.map((row) => {
    const business = stores.get(row.business_id);
    const item = itemRow(row, business);
    const entry = sales.get(row.id);
    const pricing = cardPricing(item, entry);
    return { item, business, entry, pricing, brand: row.brand };
  });
  const seedPrice = seed.price === null ? NaN : Number(seed.price);
  const ranked = rankSimilar({
    current: { id: seed.id, businessId: base.id, categoryId: base.category_id, name: seed.name, brand: seed.brand, productTypeId: seed.product_type_id ?? null, section: seed.section, price: sales.get(seed.id)?.pricing?.salePrice ?? seedPrice, tags: base.tags, ...(pointOf(base) ?? {}) },
    candidates: shaped.map((s) => ({
      id: s.item.id,
      businessId: s.business.id,
      featured: PLAN_FEATURES[s.business.plan_key]?.featured === true,
      categoryId: s.business.category_id,
      name: s.item.name,
      brand: s.brand,
      productTypeId: types.get(s.item.id) ?? null,
      section: s.item.section,
      price: s.pricing?.salePrice ?? null,
      tags: s.business.tags,
      createdAt: s.item.createdAt,
      ...(pointOf(s.business) ?? {}),
      s
    })),
    origin: visitor,
    limit,
    seed: visit
  });
  const lows = await tierFromFor(ranked.map(({ s }) => s.item.id));
  // The same business fields the home product grid gives its cards, so the card looks and behaves the same.
  return ranked.map(({ s }) => ({
    ...s.item,
    pricing: s.pricing,
    ...tierFromOf(lows, s.item.id),
    flash: s.entry ? flashParts(s.entry, live.now) : null,
    offer: chips.get(s.item.id) ?? null,
    business: cardBusinessOf(s.business, { featured: PLAN_FEATURES[s.business.plan_key]?.featured === true })
  }));
}

export async function getItemsByIds(ids, { signal = null } = {}) {
  await usdReady();
  const wanted = [...new Set(ids)].filter(isLiveId).slice(0, 24);
  if (!wanted.length) return [];
  const read = (query) => (signal ? query.abortSignal(signal) : query);
  const soft = (promise, fallback) => promise.catch(() => fallback);
  const sales = soft(flashForItems(wanted), { now: Date.now(), entries: [] });
  const lows = soft(tierFromFor(wanted), new Map());
  const rows = (unwrap(await read(supabase.from("public_items").select(CARD_COLUMNS).in("id", wanted))) ?? []).filter(isListed);
  if (!rows.length) return [];
  const shopIds = [...new Set(rows.map((row) => row.business_id))];
  const [storeRows, chips] = await Promise.all([
    read(supabase.from("public_businesses").select(SIMILAR_STORE_COLUMNS).in("id", shopIds)).then(unwrap),
    soft(chipsForShops(shopIds), new Map())
  ]);
  const stores = new Map((storeRows ?? []).map((b) => [b.id, b]));
  const [live, low] = await Promise.all([sales, lows]);
  const entries = new Map(live.entries.map((entry) => [entry.item.id, entry]));
  const byId = new Map();
  for (const row of rows) {
    const business = stores.get(row.business_id);
    if (!business) continue;
    const item = itemRow(row, business);
    const entry = entries.get(row.id);
    byId.set(row.id, {
      ...item,
      pricing: cardPricing(item, entry),
      ...tierFromOf(low, row.id),
      flash: entry ? flashParts(entry, live.now) : null,
      offer: chips.get(row.id) ?? null,
      business: cardBusinessOf(business, { featured: PLAN_FEATURES[business.plan_key]?.featured === true })
    });
  }
  return wanted.map((id) => byId.get(id)).filter(Boolean);
}

export async function getAlsoViewed(itemId, { limit = 24, signal = null } = {}) {
  if (!isLiveId(itemId)) return [];
  const call = supabase.rpc("item_also_viewed", { p_item: itemId, p_limit: limit });
  const found = unwrap(await (signal ? call.abortSignal(signal) : call)) ?? [];
  const order = (Array.isArray(found) ? found : []).map((row) => row.item_id).filter(Boolean);
  if (!order.length) return [];
  return getItemsByIds(order, { signal });
}

// "Goes well with this" (C19, items.getRelated): products that complete this one, from any shop (a soda or a juice with a pilau,
// a regulator with a gas cylinder), never more of the same kind (that is Similar items). Most live items carry no product type,
// so the item's NAME decides what it goes with (the shared complement map), and the candidates are fetched by the partner
// groups' words through the same name search Similar items uses, plus this shop's own items (at least 1 in 5 of a page is
// from this shop), plus the typed candidates and admin relations of migration 0109 when that is deployed. The shared
// rankRelated decides what qualifies and the order (`seed`: one per visit), then only the page shown is read as cards.
// An item nothing goes with (a haircut) is an empty first page, so the section is not shown.
const RELATED_OWN = 200;
export async function getRelatedPage(itemId, { page = 1, pageSize = 10, seed = null, signal = null } = {}) {
  const { complementGroupOf, complementSearchWords, rankRelated } = await import("@epicmkt/shared/related");
  await usdReady();
  const empty = { items: [], page, pageSize, hasMore: false, total: 0 };
  if (!isLiveId(itemId)) return empty;
  const read = (query) => (signal ? query.abortSignal(signal) : query);
  const self = unwrap(await read(supabase.from("public_items").select(SIMILAR_ITEM_COLUMNS).eq("id", itemId)).maybeSingle());
  if (!self) return empty;
  const asCandidate = (row) => ({
    id: row.id,
    businessId: row.business_id ?? row.businessId,
    name: row.name,
    brand: row.brand,
    productTypeId: row.product_type_id ?? row.productTypeId ?? null,
    departmentId: row.department_id ?? row.departmentId ?? null,
    availability: row.availability,
    price: row.price,
    createdAt: row.created_at ?? row.createdAt ?? ""
  });
  const current = asCandidate(self);
  const words = complementSearchWords(complementGroupOf(current));

  // Typed candidates and the admin relations (0109). Optional: a database without the function still gets name matches.
  let typed = { candidates: [], relations: [] };
  const viaTypes = await read(supabase.rpc("related_item_candidates", { p_item_id: itemId, p_limit: 200 }));
  if (!viaTypes.error && viaTypes.data?.item) typed = { candidates: viaTypes.data.candidates ?? [], relations: viaTypes.data.relations ?? [] };
  else if (viaTypes.error && !MISSING_FUNCTION.has(viaTypes.error.code)) throw viaTypes.error;
  if (!words.length && typed.relations.length === 0) return empty;

  const [byName, own] = await Promise.all([
    words.length
      ? similarViaRpc(itemId, words, read).then((rows) => rows ?? similarViaQueries({ seed: self, base: { id: self.business_id }, terms: words, section: "", read }))
      : Promise.resolve([]),
    read(supabase.from("public_items").select(SIMILAR_ITEM_COLUMNS).eq("business_id", self.business_id).neq("id", itemId).order("created_at", { ascending: false }).limit(RELATED_OWN)).then((r) => unwrap(r) ?? [])
  ]);
  const pool = new Map();
  for (const row of [...typed.candidates, ...byName, ...own]) {
    const candidate = asCandidate(row);
    if (candidate.id && candidate.id !== itemId && !pool.has(candidate.id)) pool.set(candidate.id, candidate);
  }
  const ranked = rankRelated(current, [...pool.values()], { relations: typed.relations, page, pageSize, seed });
  const ids = ranked.items.map((c) => c.id);
  if (!ids.length) return { ...ranked, items: [] };
  const rows = unwrap(await read(supabase.from("public_items").select(SIMILAR_ITEM_COLUMNS).in("id", ids))) ?? [];
  const storeIds = [...new Set(rows.map((r) => r.business_id))];
  const stores = new Map((unwrap(await read(supabase.from("public_businesses").select(SIMILAR_STORE_COLUMNS).in("id", storeIds))) ?? []).map((b) => [b.id, b]));
  let live = { now: Date.now(), entries: [] };
  try {
    live = await flashForItems(ids);
  } catch {
    // regular prices
  }
  const sales = new Map(live.entries.map((entry) => [entry.item.id, entry]));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const lows = await tierFromFor(ranked.items.map((c) => c.id));
  const items = ranked.items
    .map((c) => {
      const row = byId.get(c.id);
      const business = row && stores.get(row.business_id);
      if (!row || !business) return null;
      const item = itemRow(row, business);
      const entry = sales.get(row.id);
      return {
        ...item,
        brand: row.brand,
        fromThisShop: c.fromThisShop,
        pricing: cardPricing(item, entry),
        ...tierFromOf(lows, row.id),
        flash: entry ? flashParts(entry, live.now) : null,
        business: {
          id: business.id,
          slug: business.slug,
          name: business.name,
          verified: business.verification_level === "verified",
          featured: PLAN_FEATURES[business.plan_key]?.featured === true,
          categoryId: business.category_id,
          town: business.town ?? "",
          county: business.county ?? "",
          ...statusCard(business.hours, business.exceptions, business.timezone)
        }
      };
    })
    .filter(Boolean);
  return { ...ranked, items };
}

const PAGE = 1000;
const MAX_PAGES = 20;

const fetchPages = async (table, columns, order) => {
  const rows = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * PAGE;
    let query = supabase.from(table).select(columns);
    for (const [column, ascending] of order) query = query.order(column, { ascending });
    const data = unwrap(await query.range(from, from + PAGE - 1)) ?? [];
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows;
};

// Every public product of every live store, for the home page. Filtering, sorting and paging happen in the client.
// Sale pricing is decoration: if the flash sales cannot be read the products still show at their regular price.
export async function getAllProducts() {
  await usdReady();
  const [rows, businesses, sizeValues] = await Promise.all([
    fetchPages("public_items", `${CARD_COLUMNS},product_type_id`, [["created_at", false], ["id", true]]),
    fetchPages("public_businesses", "id,slug,name,plan_key,verification_level,category_id,town,county,hours,exceptions,timezone", [["id", true]]),
    // Stored scale values of every item's sizes (migration 0110), for the Size filter. Missing or failing: no size facets, nothing else changes.
    supabase.rpc("public_item_size_values", { p_limit: 50000 }).then(({ data, error }) => (!error && data && typeof data === "object" && !Array.isArray(data) ? data : {})).catch(() => ({}))
  ]);
  if (!rows.length) return [];
  const byId = new Map(businesses.map((b) => [b.id, b]));
  let live = { now: Date.now(), entries: [] };
  try {
    live = await liveEntries();
  } catch {
    // keep regular prices
  }
  const sales = new Map(live.entries.map((e) => [e.item.id, e]));
  const [chips, lows] = await Promise.all([chipsByItem(), tierFromFor(rows.map((row) => row.id))]);
  return rows.flatMap((row) => {
    const business = byId.get(row.business_id);
    if (!business || !isListed(row)) return [];
    const item = itemRow(row, business);
    const entry = sales.get(row.id);
    const pricing = cardPricing(item, entry);
    return [
      {
        ...item,
        pricing,
        productTypeId: row.product_type_id ?? null,
        departmentId: row.department_id ?? null,
        ...tierFromOf(lows, row.id),
        ...(Array.isArray(sizeValues[row.id]) && sizeValues[row.id].length ? { sizeValues: sizeValues[row.id] } : {}),
        flash: entry ? flashParts(entry, live.now) : null,
        offer: chips.get(row.id) ?? null,
        business: {
          id: business.id,
          slug: business.slug,
          name: business.name,
          verified: business.verification_level === "verified",
          featured: PLAN_FEATURES[business.plan_key]?.featured === true,
          categoryId: business.category_id,
          town: business.town ?? "",
          county: business.county ?? "",
          ...statusCard(business.hours, business.exceptions, business.timezone)
        }
      }
    ];
  });
}

const SHOWCASE_COLUMNS = "id,business_id,name,price,price_type,unit,section,availability,image_paths,created_at";

// One store's products as a random window, never the whole catalogue: ask for the first window and the total, and
// only when the store has more than a window's worth ask again from a random start. Ordering by id (random uuids)
// makes any window a fair sample, so a store with a thousand products costs at most two small requests.
const showcaseWindow = async (businessId, pool, rng) => {
  const read = async (from) =>
    await supabase
      .from("public_items")
      .select(SHOWCASE_COLUMNS, { count: "exact" })
      .eq("business_id", businessId)
      .order("id")
      .range(from, from + pool - 1);
  const first = await read(0);
  const total = first.count ?? first.data?.length ?? 0;
  unwrap(first);
  if (total <= pool) return { rows: first.data ?? [], total };
  const start = Math.floor(rng() * (total - pool + 1));
  if (start === 0) return { rows: first.data ?? [], total };
  return { rows: unwrap(await read(start)) ?? [], total };
};

export async function getShowcaseProducts(businessIds = [], { pool = 24, rng = Math.random } = {}) {
  await usdReady();
  const ids = [...new Set(businessIds)].filter(Boolean);
  if (!ids.length) return {};
  const businesses = unwrap(await supabase.from("public_businesses").select("id,slug").in("id", ids)) ?? [];
  const slugOf = new Map(businesses.map((b) => [b.id, b.slug]));
  const windows = await Promise.all(
    ids.filter((id) => slugOf.has(id)).map(async (id) => [id, await showcaseWindow(id, pool, rng)])
  );
  let live = { now: Date.now(), entries: [] };
  try {
    live = await flashForItems(windows.flatMap(([, { rows }]) => rows.map((row) => row.id)));
  } catch {
    // keep regular prices
  }
  const sales = new Map(live.entries.map((entry) => [entry.item.id, entry]));
  const lows = await tierFromFor(windows.flatMap(([, { rows }]) => rows.map((row) => row.id)));
  return Object.fromEntries(
    windows.map(([id, { rows, total }]) => [
      id,
      {
        total,
        items: rows.filter(isListed).map((row) => {
          const item = itemRow(row, { id, slug: slugOf.get(id) });
          const entry = sales.get(row.id);
          const pricing = cardPricing(item, entry);
          return { ...item, pricing, ...tierFromOf(lows, row.id), flash: entry ? flashParts(entry, live.now) : null };
        })
      }
    ])
  );
}

// The gallery, team and timetable are extras: if one cannot be read the page still opens without it.
const optionalRows = async (view, businessId, order) => {
  try {
    return unwrap(await supabase.from(view).select("*").eq("business_id", businessId).order(order)) ?? [];
  } catch {
    return [];
  }
};

const viewsByItem = async (businessId) => {
  try {
    const rows = unwrap(await supabase.rpc("public_item_views", { p_business_id: businessId })) ?? [];
    return new Map(rows.map((r) => [r.item_id, r.views]));
  } catch {
    return new Map();
  }
};

let categoriesCache = null;

// Just the store itself (its row and category), for pages about one product. The full getBusiness below also reads every item, the
// tiers, offers, deals, gallery, staff, timetable and view counts of the store, which a product page never shows.
export async function getBusinessLite(ref, origin = null) {
  categoriesCache ??= getCategories();
  const [row, categories] = await Promise.all([findBusiness(ref), categoriesCache]);
  if (!row) throw new NotFoundError("Business not found");
  return businessOf(row, { category: categories.find((c) => c.id === row.category_id) ?? null, services: [], origin });
}

// A store's first screen needs only its first products. The first ITEMS_FIRST rows (the shop's own order) come with the store, so a
// shop with hundreds of products does not hold the page back; getBusinessMoreItems reads the rest in pages once the page is up.
// (Reading the rest in pages also keeps a very large shop below the database's 1,000-rows-per-request cap.)
const ITEMS_FIRST = 120;
const ITEMS_PAGE = 500;
const moreItemsFor = new Map();

const itemsPage = (businessId, from, to) =>
  supabase.from("public_items").select(CARD_COLUMNS).eq("business_id", businessId).order("sort").order("created_at", { ascending: false }).range(from, to).then(unwrap);

const servicesOf = (items, { lows, chips, views }) =>
  (items ?? []).filter(isListed).map((item) => ({ ...serviceOf(item), ...tierFromOf(lows, item.id), offer: chips.get(item.id) ?? null, views: views.get(item.id) ?? 0 }));

export async function getBusiness(ref, origin = null, { onRow } = {}) {
  // The shop row, the categories and the USD rate are all independent, so they are read together, not one after another.
  categoriesCache ??= getCategories();
  const [row] = await Promise.all([findBusiness(ref), usdReady()]);
  if (!row) throw new NotFoundError("Business not found");
  // The caller can start reads that only need the shop's id (its departments, the shops nearby) now, beside the reads below.
  try { onRow?.(row); } catch { /* a failing extra read must never stop the store page */ }
  const itemsRead = itemsPage(row.id, 0, ITEMS_FIRST - 1);
  // Tier prices by shop id run beside the products. A database without migration 0219 answers null: then they are read by item ids, as before.
  const storeLowsRead = tierFromForStore(supabase, row.id);
  const lowsRead = storeLowsRead.then((found) => found ?? itemsRead.then((items) => tierFromFor((items ?? []).map((item) => item.id))));
  const [categories, items, lows, chips, deals, photos, staff, slots, views, storeLows] = await Promise.all([
    categoriesCache,
    itemsRead,
    lowsRead,
    chipsByItem(row.id),
    dealsForStore(row.id, row.timezone),
    optionalRows("public_gallery_photos", row.id, "sort"),
    optionalRows("public_staff", row.id, "sort"),
    optionalRows("public_timetable", row.id, "start_time"),
    viewsByItem(row.id),
    storeLowsRead
  ]);
  const hasMore = (items ?? []).length >= ITEMS_FIRST;
  if (hasMore) moreItemsFor.set(row.id, { lows: storeLows ?? lows, storeWide: storeLows != null, chips, views, from: ITEMS_FIRST });
  else moreItemsFor.delete(row.id);
  const services = servicesOf(items, { lows, chips, views });
  const team = teamOf(staff, services);
  const business = businessOf(row, {
    category: categories.find((c) => c.id === row.category_id) ?? null,
    services,
    origin,
    gallery: galleryOf(photos),
    team,
    timetable: timetableOf(slots, team)
  });
  return { ...business, offers: deals, hasMoreItems: hasMore };
}

// The products after the first ITEMS_FIRST of a store that getBusiness just read, in pages. Answers [] when there is nothing more
// (or this browser has not read that store).
export async function getBusinessMoreItems(businessId) {
  const state = moreItemsFor.get(businessId);
  if (!state) return [];
  const out = [];
  for (let from = state.from; ; from += ITEMS_PAGE) {
    const page = (await itemsPage(businessId, from, from + ITEMS_PAGE - 1)) ?? [];
    const lows = state.storeWide ? state.lows : await tierFromFor(page.map((item) => item.id));
    out.push(...servicesOf(page, { lows, chips: state.chips, views: state.views }));
    if (page.length < ITEMS_PAGE) break;
  }
  moreItemsFor.delete(businessId);
  return out;
}

export async function resolveShortcode(code) {
  const clean = String(code ?? "").trim().toLowerCase();
  const row = clean ? unwrap(await supabase.from("public_businesses").select("slug").eq("slug", clean).maybeSingle()) : null;
  if (!row) throw new NotFoundError("Business not found");
  return { slug: row.slug };
}

export function subscribe(onEvent, onStatus) {
  // The real client is fetched on demand (see lazySupabase.js), so the channel opens a moment after this is called.
  let stopped = false;
  let real = null;
  let channel = null;
  whenActive()
    .then(() => (stopped ? null : loadSupabase()))
    .then((client) => {
      if (stopped || !client) return;
      real = client;
      channel = client.channel("flash-sales", { config: { broadcast: { self: false } } });
      channel.on("broadcast", { event: "*" }, onEvent).subscribe((status) => onStatus?.(status));
    })
    .catch(() => onStatus?.("CHANNEL_ERROR"));
  return () => {
    stopped = true;
    if (real && channel) real.removeChannel(channel);
  };
}


// Read by api/saved.js (the Saved drawer), which loads items the way getItemDetail does but for many ids at once.
export { itemRow, liveEntries, flashForItems, typeQuantities, optionsFor, tiersFor, quantityModeFor, typeQuantity, measuredBy, CARD_COLUMNS, MISSING_FUNCTION, unwrap, failure };
