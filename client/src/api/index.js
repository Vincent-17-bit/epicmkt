import * as backend from "@epicmkt/backend";
import { looksLikeCoordinates, scrubPayload } from "@epicmkt/backend";
import * as flashApi from "./flash/index.js";
import * as browse from "./browse/index.js";
import * as offersApi from "./offers/index.js";
import * as products from "./products/index.js";
import * as savedApi from "./saved/index.js";
import { isLive } from "./flash/mode.js";

export const getCategories = () => browse.getCategories();
export const getCounties = () => browse.getCounties();
export const getCountries = () => browse.getCountries();
export const searchBusinesses = (params) => browse.searchBusinesses(params);
export const getSearchFacets = (params) => browse.getSearchFacets(params);
export const getSuggestions = (prefix, limit) => browse.getSuggestions(prefix, limit);
export const getBusiness = (ref, origin, hooks) => flashApi.getBusiness(ref, origin, hooks);
export const getBusinessMoreItems = (businessId) => flashApi.getBusinessMoreItems(businessId);
export const getBusinessLite = (ref, origin) => flashApi.getBusinessLite(ref, origin);
export const getFeaturedBusinesses = (params) => browse.getFeaturedBusinesses(params);
export const getNearbyBusinesses = (params) => browse.getNearbyBusinesses(params);
export const getSimilarBusinesses = (ref, limit) => browse.getSimilarBusinesses(ref, limit);
export const getTopSearches = (limit) => browse.getTopSearches(limit);
// Search terms and event payloads are the only things the app logs. Neither may carry a position, whichever adapter is live.
export const logSearch = (term) => (looksLikeCoordinates(term) ? Promise.resolve({ ok: false }) : quiet(() => browse.logSearch(term)));
// Analytics must never surface an error to the visitor, so these swallow failures (sync throws and rejected promises alike).
const quiet = (fn) => {
  try {
    const out = fn();
    return out && typeof out.catch === "function" ? out.catch(() => ({ ok: false })) : out;
  } catch {
    return { ok: false };
  }
};
// Live: stored in Supabase (log_business_event), which feeds the seller Performance panel. Otherwise the in-memory backend.
export const logContactEvent = (event) => quiet(() => (isLive() ? import("./events.js").then((m) => m.logBusinessEvent(event)) : backend.logContactEvent(event)));
export const logUnmetDemand = (event) => quiet(() => (isLive() ? import("./events.js").then((m) => m.logUnmetDemand(event)) : backend.logUnmetDemand(event)));
export const resolveShortcode = (code) => flashApi.resolveShortcode(code);
export const reportBusiness = async (report) => (isLive() ? (await import("./reports.js")).submitReport(report) : backend.reportBusiness(report));
export const getTowns = () => browse.getTowns();
// Events that belong to a search (they carry its searchId) are also stored for real in live mode: log_search_interaction keeps the
// query, position and result count with a salted hash and nothing else, so a search can be followed to a contact (0188).
const SEARCH_EVENTS = { product_search: "search", product_search_open: "open", item_view: "view", chat_seller_click: "chat", visit_store_click: "visit" };
export const logEvent = (name, payload) => {
  const clean = scrubPayload(payload);
  if (isLive() && SEARCH_EVENTS[name] && clean.searchId) quiet(() => import("./events.js").then((m) => m.logSearchInteraction(SEARCH_EVENTS[name], clean)));
  return quiet(() => backend.logEvent(name, clean));
};
export const getServerTime = () => flashApi.getServerTime();
export const items = {
  getDetail: (itemId, opts) => flashApi.getItemDetail(itemId, opts),
  // Where an item the seller combined into another now lives: { itemId, param } or null.
  getRedirect: (itemId) => flashApi.getItemRedirect(itemId),
  getView3d: (itemId) => flashApi.getItemView3d(itemId),
  getStoreSelective: (businessId, opts) => flashApi.getStoreSelective(businessId, opts),
  // Items like this one from other stores of the same category, ranked; [] when none or on any failure.
  getSimilar: (itemId, opts) => flashApi.getSimilarItems(itemId, opts),
  getByIds: (ids, opts) => flashApi.getItemsByIds(ids, opts),
  getAlsoViewed: (itemId, opts) => flashApi.getAlsoViewed(itemId, opts),
  // Items that go with this one, from any shop, one page at a time: { items, page, pageSize, hasMore, total } (C19).
  getRelated: (itemId, opts) => flashApi.getRelatedPage(itemId, opts),
  getAll: () => flashApi.getAllProducts(),
  // The Saved drawer: today's data for a list of item ids, { items, redirects, shops, now, fetchedAt } (api/saved.js live, flash/mock.js in demo mode).
  getSaved: (ids, hint) => savedApi.getSaved(ids, hint),
  // The home grid asks the server for one page at a time, plus the filter options and live option counts.
  getPage: (filters, opts) => products.getPage(filters, opts),
  getFacets: (scope) => products.getFacets(scope),
  // Type-ahead while typing: { terms, products, stores, categories, corrected } (lib/suggest.js has the shape).
  suggest: (prefix) => products.getSuggest(prefix),
  // Trending searches for the menu, worked out on the hour: { computedAt, live, items: [{ term, count, hot, image, ... }] }.
  getTrending: () => products.getTrending(),
  getCounts: (filters) => products.getCounts(filters),
  getShowcase: (businessIds, opts) => flashApi.getShowcaseProducts(businessIds, opts),
  // The shoe conversion chart for the size chart modal; the built-in chart when the call fails.
  getShoeConversion: () => import("./shoeConversion.js").then((m) => m.getShoeConversion())
};
export const flash = flashApi.flash;
export const offers = {
  list: (params) => offersApi.list(params),
  facets: () => offersApi.facets()
};
