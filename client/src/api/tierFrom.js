import { inKes } from "@epicmkt/shared";
import { usdItemIds } from "./shopCurrency.js";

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
