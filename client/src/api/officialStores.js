// Stores that are the official seller of their brand: of everything they sell ("all"), of some brands ("brands"), or of chosen
// products ("items"). The view official_item_ids lists the products covered by a brand or chosen one by one (migration 0227), so cards
// that do not carry a brand are labelled too.
// The list is small and changes rarely, so it is read once for the whole site and kept for a few minutes. If the read fails (for example
// the database has not had migration 0222 yet) the list is empty: no card gets the label, and nothing else changes.
import { supabase } from "./applications/lazySupabase.js";
import { whenIdle } from "../lib/idle.js";

const TTL_MS = 5 * 60 * 1000;
const KEY = "epic-official-stores";

export const brandKey = (brand) => String(brand ?? "").trim().toLowerCase();
const empty = () => ({ all: new Set(), brands: new Map(), items: new Set() });

const stored = () => {
  try {
    const rows = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
};
const remember = (rows) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(rows));
  } catch {}
};

let official = empty();
let loadedAt = 0;
let inflight = null;

/** Rows of { business_id, brand?, item_id? } -> { all, brands, items }. A row with neither a brand nor a product means every product. */
export const officialFrom = (rows) => {
  const out = empty();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r?.business_id) continue;
    const key = brandKey(r.brand);
    if (r.item_id) out.items.add(r.item_id);
    else if (!key) out.all.add(r.business_id);
    else out.brands.set(r.business_id, (out.brands.get(r.business_id) ?? new Set()).add(key));
  }
  return out;
};

/** Is this item sold by its shop as an official product? */
export const isOfficialItem = (list, shopId, brand, itemId) => {
  if (!shopId || !list) return false;
  if (list.all.has(shopId) || (itemId && list.items.has(itemId))) return true;
  const key = brandKey(brand);
  return key !== "" && Boolean(list.brands.get(shopId)?.has(key));
};

export const peekOfficialStores = () => officialFrom(stored());

const load = async () => {
  try {
    await whenIdle();
    // All columns, so this still reads on a database that does not have product choices yet; the view is then missing too.
    const [stores, products] = await Promise.all([
      supabase.from("official_stores").select("*").limit(5000),
      supabase.from("official_item_ids").select("business_id,item_id").limit(5000)
    ]);
    const rows = [...(stores.data ?? []), ...(products.data ?? [])];
    official = stores.error ? empty() : officialFrom(rows);
    if (!stores.error) remember(rows.map(({ business_id, brand, item_id }) => ({ business_id, brand, item_id })));
  } catch {
    official = empty();
  }
  loadedAt = Date.now();
};

export const loadOfficialStores = async () => {
  if (Date.now() - loadedAt >= TTL_MS) {
    inflight ??= load().finally(() => {
      inflight = null;
    });
    await inflight;
  }
  return official;
};
