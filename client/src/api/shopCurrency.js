// Shops that price in USD store their amounts in USD. The public site works in shillings (search, sorting, the visitor's currency
// switch), so every amount read from a USD shop is converted here, as it is read, at the current rate.
//
// The set of USD shops is read once and kept for a few minutes. A KES-only catalogue (every shop today) finds it empty, and then
// none of this does anything. If the read fails (for example the database has not had migration 0211 yet) the set is empty too,
// so a failure can never change a price.
import { inKes } from "@epicmkt/shared";
import { supabase } from "./applications/lazySupabase.js";

const TTL_MS = 5 * 60 * 1000;
const STALE_MS = 60 * 60 * 1000;
const STORE_KEY = "epic-usd-shops";
const MONEY = new Set(["price", "salePrice", "regularPrice", "unitPrice", "sale_price", "regular_price", "price_min", "price_high", "price_max", "priceMin", "priceMax"]);

const readSaved = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null");
    return Array.isArray(raw?.ids) && Number.isFinite(raw.at) && Date.now() - raw.at < STALE_MS ? raw : null;
  } catch {
    return null;
  }
};

const saved = readSaved();
let usd = new Set(saved?.ids ?? []);
let loadedAt = saved?.at ?? 0;
let known = saved !== null;
let inflight = null;

const load = async () => {
  try {
    const { data, error } = await supabase.from("public_businesses").select("id").eq("currency", "USD").limit(2000);
    if (error || !Array.isArray(data)) {
      usd = new Set();
    } else {
      usd = new Set(data.map((r) => r.id));
      known = true;
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify({ ids: [...usd], at: Date.now() }));
      } catch {
        known = true;
      }
    }
  } catch {
    usd = new Set();
  }
  loadedAt = Date.now();
};

/** Wait until the set of USD shops is known. A device that saw it within the hour answers at once and refreshes it in the background. Never throws. */
export const usdReady = () => {
  if (Date.now() - loadedAt < TTL_MS) return Promise.resolve();
  inflight ??= load().finally(() => {
    inflight = null;
  });
  return known ? Promise.resolve() : inflight;
};

export const isUsdShop = (businessId) => usd.size > 0 && usd.has(businessId);
export const anyUsdShop = () => usd.size > 0;
export const setUsdShopsForTests = (ids) => {
  usd = new Set(ids);
  loadedAt = Date.now();
  known = true;
};

/** A copy of a database row with its money fields in shillings, when the shop prices in USD. Other rows come back unchanged. */
export const rowInKes = (row, businessId = row?.business_id) => {
  if (!row || !isUsdShop(businessId)) return row;
  const out = { ...row };
  for (const k of ["price", "price_min", "price_high", "price_max", "sale_price"]) if (k in out) out[k] = inKes(out[k], "USD");
  if (Array.isArray(out.variants)) out.variants = deepInKes(out.variants); // the item's own list of priced options
  return out;
};

/** A public_flash_sales row of a USD shop in shillings: both prices, a money discount (not a percent), and per-option sale prices. */
export const flashRowInKes = (row) => {
  if (!row || !isUsdShop(row.business_id)) return row;
  const out = { ...row, regular_price: inKes(row.regular_price, "USD"), sale_price: inKes(row.sale_price, "USD") };
  if (row.discount_type === "amount_off" || row.discount_type === "sale_price") out.discount_value = inKes(row.discount_value, "USD");
  if (Array.isArray(row.variant_overrides)) out.variant_overrides = deepInKes(row.variant_overrides);
  return out;
};

/** An offer of a USD shop in shillings: the amount off, a multi-buy or bundle price, and the minimum spend. Percentages and quantities are untouched. */
export const offerInKes = (offer) => {
  if (!offer || !isUsdShop(offer.businessId)) return offer;
  const c = { ...(offer.config ?? {}) };
  if ("amount" in c) c.amount = inKes(c.amount, "USD");
  if (offer.kind === "multi_buy" && "price" in c) c.price = inKes(c.price, "USD");
  if (offer.kind === "bundle" && (c.rewardType === "bundle_price" || c.rewardType === "amount_off") && "rewardValue" in c) c.rewardValue = inKes(c.rewardValue, "USD");
  const conditions = { ...(offer.conditions ?? {}) };
  if (conditions.minSpend !== undefined && conditions.minSpend !== null && conditions.minSpend !== "") conditions.minSpend = inKes(conditions.minSpend, "USD");
  return { ...offer, config: c, conditions };
};

/** A payload of options, quantity prices or the like, deep-copied with every money field converted. Used for one item of a USD shop. */
export const deepInKes = (value) => {
  if (Array.isArray(value)) return value.map(deepInKes);
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = MONEY.has(k) && (typeof v === "number" || (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)))) ? inKes(v, "USD") : deepInKes(v);
    return out;
  }
  return value;
};

/** An item's custom-size config of a USD shop in shillings: the base and per-unit prices (the size where the extra price starts is not money). */
export const customSizeInKes = (config) => {
  if (!config || typeof config !== "object" || !config.price) return config;
  const price = { ...config.price };
  if ("base" in price) price.base = inKes(price.base, "USD");
  if ("perUnit" in price) price.perUnit = inKes(price.perUnit, "USD");
  return { ...config, price };
};

/** For `items`-keyed lookups (tier-from prices): the ids among `itemIds` that belong to USD shops. One read, and only when a USD shop exists. */
export const usdItemIds = async (itemIds) => {
  await usdReady();
  if (!usd.size || !itemIds.length) return new Set();
  try {
    const { data } = await supabase.from("public_items").select("id,business_id").in("id", itemIds.slice(0, 200));
    return new Set((data ?? []).filter((r) => usd.has(r.business_id)).map((r) => r.id));
  } catch {
    return new Set();
  }
};
