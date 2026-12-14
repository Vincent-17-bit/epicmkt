// Shops that price in USD store their amounts in USD. The public site works in shillings (search, sorting, the visitor's currency
// switch), so every amount read from a USD shop is converted here, as it is read, at the current rate.
//
// The set of USD shops is read once and kept for a few minutes. A KES-only catalogue (every shop today) finds it empty, and then
// none of this does anything. If the read fails (for example the database has not had migration 0211 yet) the set is empty too,
// so a failure can never change a price.
import { inKes } from "@epicmkt/shared";
import { supabase } from "./applications/lazySupabase.js";

const TTL_MS = 5 * 60 * 1000;
const MONEY = new Set(["price", "salePrice", "regularPrice", "unitPrice", "sale_price", "regular_price", "price_min", "price_high", "price_max", "priceMin", "priceMax"]);

let usd = new Set();
let loadedAt = 0;
let inflight = null;

const load = async () => {
  try {
    const { data, error } = await supabase.from("public_businesses").select("id").eq("currency", "USD").limit(2000);
    usd = error || !Array.isArray(data) ? new Set() : new Set(data.map((r) => r.id));
  } catch {
    usd = new Set();
  }
  loadedAt = Date.now();
};

/** Wait until the set of USD shops is known (one small read at most every few minutes). Never throws. */
export const usdReady = () => {
  if (Date.now() - loadedAt < TTL_MS) return Promise.resolve();
  inflight ??= load().finally(() => {
    inflight = null;
  });
  return inflight;
};

export const isUsdShop = (businessId) => usd.size > 0 && usd.has(businessId);
export const anyUsdShop = () => usd.size > 0;
export const setUsdShopsForTests = (ids) => {
  usd = new Set(ids);
  loadedAt = Date.now();
};

/** A copy of a database row with its money fields in shillings, when the shop prices in USD. Other rows come back unchanged. */
export const rowInKes = (row, businessId = row?.business_id) => {
  if (!row || !isUsdShop(businessId)) return row;
  const out = { ...row };
  for (const k of ["price", "price_min", "price_high", "price_max", "sale_price"]) if (k in out) out[k] = inKes(out[k], "USD");
  return out;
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
