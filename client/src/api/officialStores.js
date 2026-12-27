// Stores that are the official seller of their brand: either of everything they sell ("all"), or only of some brands ("brands").
// The list is small and changes rarely, so it is read once for the whole site and kept for a few minutes. If the read fails (for example
// the database has not had migration 0222 yet) the list is empty: no card gets the label, and nothing else changes.
import { supabase } from "./applications/lazySupabase.js";
import { whenIdle } from "../lib/idle.js";

const TTL_MS = 5 * 60 * 1000;
const KEY = "epic-official-stores";

export const brandKey = (brand) => String(brand ?? "").trim().toLowerCase();
const empty = () => ({ all: new Set(), brands: new Map() });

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

/** Rows of { business_id, brand } -> { all: Set(shop ids), brands: Map(shop id -> Set(lower-case brands)) }. A row with no brand means every product. */
export const officialFrom = (rows) => {
  const out = empty();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r?.business_id) continue;
    const key = brandKey(r.brand);
    if (!key) out.all.add(r.business_id);
    else out.brands.set(r.business_id, (out.brands.get(r.business_id) ?? new Set()).add(key));
  }
  return out;
};

/** Is this item sold by its shop as an official product? Everything of an "all" shop, or an item whose brand is on the shop's list. */
export const isOfficialItem = (list, shopId, brand) => {
  if (!shopId || !list) return false;
  if (list.all.has(shopId)) return true;
  const key = brandKey(brand);
  return key !== "" && Boolean(list.brands.get(shopId)?.has(key));
};

export const peekOfficialStores = () => officialFrom(stored());

const load = async () => {
  try {
    await whenIdle();
    const { data, error } = await supabase.from("official_stores").select("business_id,brand").limit(5000);
    official = error ? empty() : officialFrom(data);
    if (!error) remember(data);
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
