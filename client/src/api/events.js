import { supabase } from "./applications/lazySupabase.js";
import { EVENT_TYPES } from "@epicmkt/shared";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Live mode: one call to log_business_event. The database reads the caller's address from the request headers, hashes it with a
// daily salt and drops repeats within the hour, so nothing here sends or stores an address. Never throws.
// A buyer's tap on "Let the seller know" (log_unmet_demand). The database dedupes per buyer per day and stores only a salted hash.
export async function logUnmetDemand({ businessId, itemId, filters }) {
  if (!UUID.test(String(businessId ?? "")) || !UUID.test(String(itemId ?? "")) || !filters || typeof filters !== "object") return { ok: false };
  try {
    await supabase.rpc("log_unmet_demand", { p_shop: businessId, p_item: itemId, p_filters: filters });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function logBusinessEvent({ businessId, type, itemId = null }) {
  if (!EVENT_TYPES.includes(type) || !UUID.test(String(businessId ?? ""))) return { ok: false };
  const item = itemId && UUID.test(String(itemId)) ? itemId : null;
  try {
    await supabase.rpc("log_business_event", { p_business_id: businessId, p_type: type, p_item_id: item });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

// One row per search, open or contact that belongs to a search (log_search_interaction, migration 0188). The database reads the
// caller's address from the request headers, hashes it with a daily salt and rate-limits; nothing here sends an address or an account.
// `kind` is search | open | view | chat | visit. Never throws.
export async function logSearchInteraction(kind, p) {
  if (!["search", "open", "view", "chat", "visit"].includes(kind) || !/^[a-z0-9]{6,16}$/.test(String(p?.searchId ?? ""))) return { ok: false };
  const item = p.itemId && UUID.test(String(p.itemId)) ? p.itemId : null;
  const shown = Array.isArray(p.shown) ? p.shown.filter((id) => UUID.test(String(id))).slice(0, 48) : null;
  try {
    await supabase.rpc("log_search_interaction", {
      p_kind: kind, p_search_id: p.searchId, p_query: typeof p.q === "string" ? p.q.slice(0, 80) : "", p_item_id: item,
      p_position: Number.isFinite(Number(p.position)) ? Math.floor(Number(p.position)) : null,
      p_result_count: Number.isFinite(Number(p.resultCount)) ? Math.floor(Number(p.resultCount)) : null,
      p_page: Number.isFinite(Number(p.page)) ? Math.floor(Number(p.page)) : null,
      p_sort: typeof p.sort === "string" ? p.sort.slice(0, 24) : null, p_corrected: p.corrected ? true : false, p_shown: shown
    });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
