import { inKes } from "@epicmkt/shared";
import { isUsdShop, usdItemIds } from "./shopCurrency.js";

export const tierFromFor = async (supabase, ids) => {
  const list = [...new Set(ids)].filter(Boolean).slice(0, 200);
  if (!list.length) return new Map();
  try {
    const found = await supabase.rpc("public_items_tier_from", { p_ids: list });
    if (found.error || !Array.isArray(found.data)) return new Map();
    const usd = await usdItemIds(list); // empty unless some shop prices in USD
    return new Map(found.data.map((r) => [r.item_id, { price: usd.has(r.item_id) ? inKes(Number(r.price), "USD") : Number(r.price), minQty: Number(r.min_qty) }]));
  } catch {
    return new Map();
  }
};

export const tierFromOf = (map, id) => (map.has(id) ? { tierFrom: map.get(id) } : {});

// The same, for a whole shop by its id (migration 0219): needs no item ids, so it can run beside the products read. Returns null when the
// function is not there yet or fails, so the caller can fall back to reading by ids.
export const tierFromForStore = async (supabase, businessId) => {
  try {
    const found = await supabase.rpc("public_store_tier_from", { p_business: businessId });
    if (found.error || !Array.isArray(found.data)) return null;
    const usd = isUsdShop(businessId);
    return new Map(found.data.map((r) => [r.item_id, { price: usd ? inKes(Number(r.price), "USD") : Number(r.price), minQty: Number(r.min_qty) }]));
  } catch {
    return null;
  }
};
