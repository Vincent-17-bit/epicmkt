// What a search leaves behind for the analytics log, and how it follows a shopper from the results to the item page.
//
// One short random searchId is made per SEARCH (a query with its filters and sort), never per person, and is not kept anywhere but
// in this tab's sessionStorage. It is attached to product_search, product_search_open and, when the visit came from a result,
// to item_view / chat_seller_click / visit_store_click, so a search can be followed to a contact without knowing who made it.
//
// Privacy: no name, phone, address, account or device id, and no position (the api layer runs every payload through scrubPayload
// as well). A query that reads as a phone number, an email or a coordinate pair is not logged at all.

export const QUERY_MAX = 80;
export const SHOWN_MAX = 48;
export const CONTEXT_MAX_AGE_MS = 30 * 60 * 1000;
const KEY = "epic.searchContext";

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
/** 10 characters from a 32-letter alphabet: about 50 bits, enough to tell today's searches apart, and it names nobody. */
export function newSearchId() {
  const bytes = new Uint8Array(10);
  (globalThis.crypto?.getRandomValues?.bind(globalThis.crypto) ?? ((a) => a.map(() => Math.floor(Math.random() * 256))))(bytes);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

const COORDS = /-?\d{1,3}\.\d{3,}\s*[,;/\s]\s*-?\d{1,3}\.\d{3,}/;
const EMAIL = /\S+@\S+\.\S+/;
const clean = (q) => (typeof q === "string" ? q.replace(/\s+/g, " ").trim().slice(0, QUERY_MAX) : "");
/** A real query that is not personal: not empty, not a phone number (7+ digits once spaces and dashes are gone), email or coordinates. */
export function isLoggableQuery(q) {
  const text = clean(q);
  if (!text) return false;
  if (EMAIL.test(text) || COORDS.test(text)) return false;
  if (text.replace(/[\s()+-]/g, "").replace(/\D/g, "").length >= 7 && /^[\d\s()+-]+$/.test(text)) return false;
  return true;
}

const count = (n, min) => Math.max(min, Math.floor(Number.isFinite(Number(n)) ? Number(n) : min));
const idOk = (id) => typeof id === "string" && /^[a-z0-9]{6,16}$/.test(id);

/** The product_search payload, or null when there is nothing to log. */
export function searchPayload({ q, resultCount, page, sort, searchId, corrected, shown }) {
  if (!isLoggableQuery(q) || !idOk(searchId)) return null;
  const out = { q: clean(q), resultCount: count(resultCount, 0), page: count(page, 1), sort: typeof sort === "string" ? sort.slice(0, 24) : "featured", searchId };
  if (typeof corrected === "string" && corrected.trim()) out.corrected = clean(corrected);
  if (Array.isArray(shown) && shown.length) out.shown = shown.filter((id) => typeof id === "string").slice(0, SHOWN_MAX);
  return out;
}

/** The product_search_open payload, or null when there is nothing to log. */
export function openPayload({ q, itemId, position, resultCount, page, searchId }) {
  if (!isLoggableQuery(q) || !idOk(searchId) || !itemId) return null;
  return { itemId, position: count(position, 1), q: clean(q), resultCount: count(resultCount, 0), page: count(page, 1), searchId };
}

const store = () => {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
};

/** Remember the result that was opened, for the item page that is about to load. Never throws. */
export function rememberOpen(payload, now = Date.now()) {
  if (!payload) return;
  try {
    store()?.setItem(KEY, JSON.stringify({ itemId: payload.itemId, searchId: payload.searchId, q: payload.q, position: payload.position, at: now }));
  } catch {
    /* private mode or blocked: the contact simply carries no search context */
  }
}

/** The remembered open, if it is for this item and fresh. */
export function readContext(itemId, now = Date.now()) {
  try {
    const raw = store()?.getItem(KEY);
    if (!raw) return null;
    const c = JSON.parse(raw);
    if (!c || c.itemId !== itemId || !idOk(c.searchId) || now - Number(c.at) > CONTEXT_MAX_AGE_MS) return null;
    return c;
  } catch {
    return null;
  }
}

/** What item_view / chat_seller_click / visit_store_click add when the visit came from a search result; {} otherwise. */
export function contactContext(itemId, now = Date.now()) {
  const c = readContext(itemId, now);
  return c ? { searchId: c.searchId, q: c.q, position: c.position } : {};
}
