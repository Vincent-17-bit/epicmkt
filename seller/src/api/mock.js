import { SUPPORTED_CURRENCIES, isValidPin, nairobiNow, safeShopZone, validateWeeklyHours, GALLERY_CAPTION_MAX, PAIR_CATEGORIES, TIMETABLE_CATEGORIES, limitsFor, validateSlotDraft, validateStaffDraft, CRITICAL_EVENTS, mergeSettings, resolveSettings, summarizeLogins, passwordProblems, enrichItems, computeStats, previewPriceChange, applyPricePreview, validateSavedViews, MAX_SAVED_VIEWS, statusFromCount, storedItemDetails, storedVariants, normalizePerformance, isPerformanceRange, normalizeValueKey, validateOpenValue, matchOpenValues } from "@epicmkt/shared";
import { cleanGift, checkGift, checkItemWindow, businessDay } from "@epicmkt/shared";
import { normalizeSocials, validateCustomSize } from "@epicmkt/shared";
import { MEDIA3D, checkOptionIds, checkTicketRequest, hasView3d, inspectGlb, view3dIssues } from "@epicmkt/shared";
import { isValidPhone, toE164 } from "@epicmkt/shared/phone";
import { maskPhone } from "@epicmkt/shared";
import { ApiError } from "./errors.js";
import { checkItemShipping, checkShipping, cleanCountries, deliveryInfo, flashOptionTable, similarGroups, validateTiers } from "@epicmkt/shared";
import { WORKS_WITH_TYPES } from "@epicmkt/shared";
import { PAGE_LIMITS, checkItemDelivery, checkNotices, checkWorksWith, isMediaId, worksWithForm } from "@epicmkt/shared";
import { OTHER_TYPE_ID, buildAvailability, checkItemMeasure, cleanSizeChartOverride, comboKey, productTypeById, scalePrice, sellerProductTypesPayload, specIssues, storedOptions } from "@epicmkt/shared";
import { listSizeCharts as demoSizeCharts } from "@epicmkt/backend";
import { BULK_ACTIONS, EXCEPTION_LIMIT, lastDayOf, FLASH_MAX_MS, checkProofBatch, checkReply, flashQuota, inspectProof, validateException, validateFlashSale, validateOffer, offerPhase, offerQuota } from "@epicmkt/shared";
import { addCalendarMonth, buildPaymentInstructions, categoryChangeQuote, dayOf, isMpesaCode, listingState, normalizeMpesaCode, renewalPlan } from "@epicmkt/shared/billing";


const DEMO = { sellerId: "ES100001", password: "Demo-Passw0rd", phone: "+254712345678", name: "Demo Shop", plan: "standard", status: "live" };
const OTP = "123456";
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;

const state = {
  password: DEMO.password,
  otp: null, // what the last code was for: { purpose, channel, target }
  signedIn: false,
  failures: new Map(),
  changes: [],
  business: { name: DEMO.name, plan_key: DEMO.plan, status: DEMO.status, tagline: null },
  priceConfirmedAt: null,
  settings: {},
  logins: [],
  others: 2,
};

const wait = () => new Promise((r) => setTimeout(r, 120));

export const resetMock = () => {
  gated.clear();
  state.password = DEMO.password;
  state.otp = null;
  state.signedIn = false;
  state.failures.clear();
  state.changes = [];
  state.business = { name: DEMO.name, plan_key: DEMO.plan, status: DEMO.status, tagline: null };
  state.priceConfirmedAt = null;
  state.settings = {};
  state.logins = [];
  state.others = 2;
  resetBilling();
};

const signedIn = () => {
  if (!state.signedIn) throw new ApiError("unauthorized");
};
// Same rule as the server: a suspended seller can read and answer messages, and do nothing else.
const writer = () => {
  signedIn();
  if (bill.business?.status === "suspended") throw new ApiError("account_suspended");
};

// The seller's own email works as a sign-in name once they have verified it.
const sellerIdFor = (identifier) => {
  const id = String(identifier ?? "").trim();
  if (id.includes("@")) {
    const b = bill.business;
    return b?.loginEmailVerified && b.loginEmail === id.toLowerCase() ? DEMO.sellerId : null;
  }
  return id.toUpperCase() === DEMO.sellerId ? DEMO.sellerId : null;
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const maskEmail = (e) => e.replace(/^([^@])[^@]*(@.+)$/, "$1*******$2");

const logLogin = (success) => {
  state.logins.push({ id: `l${state.logins.length + 1}`, success, user_agent: (typeof navigator !== "undefined" && navigator.userAgent) || "", created_at: new Date().toISOString() });
  if (state.logins.length > 200) state.logins.shift();
};

// Demo: the admin app's demo token is "demo". Anything else is an expired or used link.
export const adminAccess = async (tokenHash) => {
  await wait();
  if (tokenHash !== "demo") throw new ApiError("link_invalid", "This link has expired or was already used.");
  state.signedIn = true;
  return { ok: true };
};
export const login = async (identifier, password) => {
  await wait();
  const typed = String(identifier).trim().toLowerCase();
  const sid = sellerIdFor(identifier);
  const key = sid ? sid.toLowerCase() : typed;
  const f = state.failures.get(key) ?? { n: 0, until: 0 };
  if (f.until > Date.now()) throw new ApiError("locked", "Seller ID or password is incorrect.", { retryAfter: Math.ceil((f.until - Date.now()) / 1000) });
  if (sid && password === state.password) {
    state.failures.delete(key);
    state.signedIn = true;
    logLogin(true);
    return { expiresAt: Math.floor(Date.now() / 1000) + 3600 };
  }
  f.n = f.until && f.until <= Date.now() ? 1 : f.n + 1;
  f.until = f.n >= MAX_FAILURES ? Date.now() + LOCK_MS : 0;
  state.failures.set(key, f);
  if (sid) logLogin(false);
  if (f.until) throw new ApiError("locked", "Seller ID or password is incorrect.", { retryAfter: LOCK_MS / 1000 });
  throw new ApiError("invalid_credentials", "Seller ID or password is incorrect.");
};
export const logout = async () => { state.signedIn = false; };
const FORGOT_MESSAGE = "If we found an account, we have sent a code. Email codes only work once you have added and verified your email in Account.";
export const forgotRequest = async ({ identifier, channel = "sms" } = {}) => {
  await wait();
  const b = bill.business;
  const emailOk = channel !== "email" || b?.loginEmailVerified;
  state.otp = sellerIdFor(identifier) && emailOk ? { purpose: "forgot_password", channel, target: null } : null;
  return { ok: true, message: FORGOT_MESSAGE };
};
export const forgotVerify = async ({ identifier, code, newPassword }) => {
  await wait();
  const sid = sellerIdFor(identifier);
  const problems = passwordProblems(newPassword, { sellerId: sid ?? String(identifier).toUpperCase(), phone: DEMO.phone });
  if (problems.length) throw new ApiError("weak_password", undefined, { problems });
  if (!sid || code !== OTP) throw new ApiError("invalid_code", "That code is not valid or has expired.");
  state.password = newPassword;
  bill.business.mustChangePassword = false;
  bill.business.passwordChangedAt = new Date().toISOString();
  return { ok: true };
};
export const requestOtp = async ({ purpose = "change_password", channel = "sms", email, phone, currentPassword } = {}) => {
  signedIn();
  await wait();
  const b = bill.business;
  if (purpose === "verify_phone") {
    // Same order as the server: the password first (nothing is sent on a wrong one), then the number.
    if (!currentPassword) throw new ApiError("bad_request");
    if (currentPassword !== state.password) throw new ApiError("invalid_password");
    if (!isValidPhone(String(phone ?? ""))) throw new ApiError("bad_request");
    const target = toE164(String(phone));
    if (target === (b.phone ?? DEMO.phone)) throw new ApiError("no_change");
    state.otp = { purpose, channel: "sms", target };
    return { ok: true, channel: "sms", sentTo: maskPhone(target) };
  }
  if (purpose === "verify_email") {
    if (currentPassword && currentPassword !== state.password) throw new ApiError("invalid_password"); // optional here, like the server
    const address = String(email ?? "").trim().toLowerCase();
    if (!EMAIL.test(address)) throw new ApiError("bad_request");
    if (address === "taken@example.com") throw new ApiError("email_in_use");
    state.otp = { purpose, channel: "email", target: address };
    return { ok: true, channel: "email", sentTo: maskEmail(address) };
  }
  if (channel === "email") {
    if (!b.loginEmailVerified) throw new ApiError("email_not_verified");
    state.otp = { purpose, channel: "email", target: null };
    return { ok: true, channel: "email", sentTo: maskEmail(b.loginEmail) };
  }
  state.otp = { purpose, channel: "sms", target: null };
  return { ok: true, channel: "sms", sentTo: "+2547*****678" };
};
export const changePassword = async ({ code, newPassword }) => {
  signedIn();
  await wait();
  const problems = passwordProblems(newPassword, { sellerId: DEMO.sellerId, phone: DEMO.phone });
  if (problems.length) throw new ApiError("weak_password", undefined, { problems });
  if (code !== OTP) throw new ApiError("invalid_code", "That code is not valid or has expired.");
  state.password = newPassword;
  bill.business.mustChangePassword = false;
  bill.business.passwordChangedAt = new Date().toISOString();
  return { ok: true };
};
export const setLoginEmail = async ({ code, currentPassword }) => {
  signedIn();
  await wait();
  if (currentPassword !== state.password) throw new ApiError("invalid_password");
  if (code !== OTP || state.otp?.purpose !== "verify_email") throw new ApiError("invalid_code", "That code is not valid or has expired.");
  bill.business.loginEmail = state.otp.target;
  bill.business.loginEmailVerified = true;
  state.otp = null;
  return { ok: true, loginEmail: bill.business.loginEmail };
};
export const setLoginPhone = async ({ code, currentPassword, alsoWhatsapp = false }) => {
  signedIn();
  await wait();
  if (currentPassword !== state.password) throw new ApiError("invalid_password");
  if (code !== OTP || state.otp?.purpose !== "verify_phone") throw new ApiError("invalid_code", "That code is not valid or has expired.");
  const target = state.otp.target;
  const whatsappChanged = alsoWhatsapp === true && bill.business.whatsapp !== target;
  bill.business.phone = target;
  state.business.phone = target;
  if (whatsappChanged) { bill.business.whatsapp = target; state.business.whatsapp = target; }
  state.otp = null;
  return { ok: true, phone: target, whatsappChanged };
};
export const updateProfile = async (patch) => {
  writer();
  await wait();
  const allowed = ["tagline", "description", "whatsapp", "email", "socials", "amenities", "payment_methods", "delivery_area", "address", "logo_path", "cover_path", "tags", "announcement", "profile"];
  const bad = Object.keys(patch).find((k) => !allowed.includes(k));
  if (bad) throw new ApiError("field_not_allowed", `field_not_allowed:${bad}`);
  if ("announcement" in patch && patch.announcement && state.business.plan_key !== "premium") throw new ApiError("premium_only");
  if ("whatsapp" in patch && patch.whatsapp && !isValidPhone(String(patch.whatsapp))) throw new ApiError("invalid_whatsapp");
  if ("whatsapp" in patch && patch.whatsapp) patch = { ...patch, whatsapp: toE164(String(patch.whatsapp)) };
  Object.assign(state.business, patch);
  if ("whatsapp" in patch) bill.business.whatsapp = patch.whatsapp; // the same number the Account page shows
  return { ...state.business };
};
export const setTimezone = async (timezone) => {
  writer();
  await wait();
  const tz = String(timezone ?? "").trim();
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
  } catch {
    throw new ApiError("invalid_timezone");
  }
  if (!tz) throw new ApiError("invalid_timezone");
  bill.business.timezone = tz;
  return tz;
};
// The shop's currency (migration 0191): chosen once, before anything is priced. Once the shop has items, offers or flash sales
// every amount has a meaning in that currency, so it cannot change (the database refuses it the same way).
export const setCurrency = async (currency, country) => {
  writer();
  await wait();
  const cur = String(currency ?? "").trim().toUpperCase();
  if (!SUPPORTED_CURRENCIES.includes(cur)) throw new ApiError("invalid_currency");
  const cc = String(country ?? "").trim().toUpperCase();
  if (cc && !/^[A-Z]{2}$/.test(cc)) throw new ApiError("invalid_country");
  const b = bill.business;
  const priced = bill.items.length > 0 || bill.offers.length > 0 || bill.flash.length > 0;
  if (cur !== (b.currency ?? "KES") && priced) throw new ApiError("currency_locked");
  b.currency = cur;
  if (cc) b.country = cc;
  return { currency: b.currency, country: b.country ?? "KE" };
};
// The exchange rates a shop owner sees "buyers will see about..." from. A fixture in the demo; the same snapshot every visitor reads when live.
export const getCurrencyRates = async () => ({ base: "USD", rates: { USD: 1, KES: 129.2 }, fetchedAt: new Date().toISOString(), source: "mock" });
export const saveWeeklyHours = async (hours) => {
  writer();
  await wait();
  const result = validateWeeklyHours(hours);
  if (!result.ok) throw new ApiError(result.errors[0].error);
  bill.business.hours = result.value;
  return { ...result.value };
};
// Mirrors seller_set_location: the pin has to sit inside Kenya's box, the address is optional.
export const setLocation = async ({ lat, lng, address } = {}) => {
  writer();
  await wait();
  const ok = (n, lo, hi) => typeof n === "number" && Number.isFinite(n) && n >= lo && n <= hi;
  // Kenyan shops: inside Kenya's box. Any other country: a real position on Earth (not 0, 0). The same rule as seller_set_location and shared/src/places.js.
  if (!isValidPin({ lat, lng }, bill.business.country ?? "KE") || !ok(lat, -90, 90) || !ok(lng, -180, 180)) throw new ApiError("invalid_location");
  if (address != null && String(address).length > 200) throw new ApiError("invalid_address");
  const round = (n) => Math.round(n * 1e6) / 1e6;
  bill.business.lat = round(lat);
  bill.business.lng = round(lng);
  if (address != null) bill.business.address = String(address).trim() || null;
  return { lat: bill.business.lat, lng: bill.business.lng, address: bill.business.address ?? null };
};
// Mirrors seller_set_delivery: a yes or no.
export const setDelivery = async ({ offers } = {}) => {
  writer();
  await wait();
  if (typeof offers !== "boolean") throw new ApiError("invalid_offers");
  bill.business.delivers = offers;
  return deliveryInfo({ delivery: { offers } });
};
// Mirror seller_shipping, seller_set_shipping, seller_item_shipping and seller_set_item_shipping: the same checks and error codes.
export const getShipping = async () => {
  signedIn();
  await wait();
  return copy(bill.business.overseas ?? { ships: false, countries: [], note: "" });
};
export const setShipping = async ({ ships, countries, note = null } = {}) => {
  writer();
  await wait();
  const errors = checkShipping({ ships, countries, note });
  if (errors.length) throw new ApiError(errors[0]);
  bill.business.overseas = { ships, countries: cleanCountries(countries), note: (note ?? "").trim() };
  return copy(bill.business.overseas);
};
export const getItemShipping = async (id) => {
  signedIn();
  await wait();
  return copy(bill.itemShipping?.[id] ?? { localOnly: false, blocked: [] });
};
export const setItemShipping = async (id, { localOnly, blocked = [] } = {}) => {
  writer();
  await wait();
  const errors = checkItemShipping({ localOnly, blocked });
  if (errors.length) throw new ApiError(errors[0]);
  bill.itemShipping = { ...(bill.itemShipping ?? {}), [id]: { localOnly, blocked: localOnly ? [] : cleanCountries(blocked) } };
  return copy(bill.itemShipping[id]);
};
const mockSeason = () => {
  const on = typeof localStorage !== "undefined" && localStorage.getItem("epicmkt.season") === "off" ? false : true;
  return on ? { id: "christmas", name: "Christmas & New Year", theme: "christmas", startsOn: "2026-12-01", endsOn: "2027-01-05", upcoming: false } : null;
};
export const getLiveSeason = async () => {
  await wait();
  return mockSeason();
};
export const getItemSeason = async (id) => {
  signedIn();
  await wait();
  const season = mockSeason();
  return copy({ season, ...(season ? { tagged: false, giftTitle: "", giftNote: "", from: null, until: null, ...(bill.itemSeason?.[id] ?? {}) } : { tagged: false }) });
};
export const setItemSeason = async (id, { tagged, giftTitle = "", giftNote = "", from = "", until = "" } = {}) => {
  writer();
  await wait();
  const season = mockSeason();
  if (!season) throw new ApiError("no_live_season");
  const badWindow = checkItemWindow(season, from, until, businessDay(Date.now()));
  if (badWindow) throw new ApiError(badWindow);
  const gift = cleanGift(giftTitle, giftNote);
  const errors = checkGift(giftTitle, giftNote);
  if (errors) throw new ApiError(errors);
  bill.itemSeason = { ...(bill.itemSeason ?? {}), [id]: { tagged: Boolean(tagged), ...gift, from: from || null, until: until || null } };
  return getItemSeason(id);
};
// Demo twin of seller_unmet_demand: a few shoppers' asks on the demo items, so the page has something to show.
export const getUnmetDemand = async (period = 7) => {
  signedIn();
  await wait();
  if (![7, 30].includes(period)) throw new ApiError("invalid_period");
  const rows = [
    { itemId: "demo-1", itemName: "Samsung Galaxy S26", filters: { brand: "samsung", storage: "512 gb" }, count: period === 30 ? 19 : 12 },
    { itemId: "demo-1", itemName: "Samsung Galaxy S26", filters: { colour: "pink" }, count: period === 30 ? 7 : 3 }
  ];
  return { period, total: rows.reduce((n, r) => n + r.count, 0), rows };
};
// ---- Combine similar items: the demo twin of migration 0116 (same checks and error names) ----
const slug = (label) => String(label).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
const ownMergeable = () => bill.items.filter((i) => !i.removedByAdmin && i.visible && !i.draft && !(bill.options.get(i.id)?.axes?.length));
export const getSimilarGroups = async () => {
  signedIn();
  await wait();
  return copy(similarGroups(ownMergeable().filter((i) => !bill.redirects?.has(i.id)).map((i) => ({ ...i, productTypeId: i.productTypeId ?? null })))
    .map((g) => ({ key: g.key, productTypeId: g.items[0].productTypeId ?? null, items: g.items.map((i) => ({ id: i.id, name: i.name, price: i.price, salePrice: i.salePrice ?? null, productTypeId: i.productTypeId ?? null })) })));
};
export const mergeItems = async (ids, spec) => {
  writer();
  await wait();
  const list = Array.isArray(ids) ? ids : [];
  if (list.length < 2 || list.length > 12 || new Set(list).size !== list.length) throw new ApiError("invalid_items");
  const name = String(spec?.name ?? "").trim();
  if (name.length < 2 || name.length > 120) throw new ApiError("invalid_name");
  const axesIn = spec?.axes;
  if (!Array.isArray(axesIn) || axesIn.length < 1 || axesIn.length > 2) throw new ApiError("invalid_axes");
  const items = list.map((id) => bill.items.find((i) => i.id === id && !i.removedByAdmin));
  if (items.some((i) => !i)) throw new ApiError("item_not_found");
  for (const i of items) {
    if (bill.options.get(i.id)?.axes?.length) throw new ApiError("has_options");
    if (i.draft) throw new ApiError("item_is_draft");
    if (!(i.price >= 0) || i.price === null) throw new ApiError("price_required");
    if (bill.redirects?.has(i.id)) throw new ApiError("already_merged");
  }
  const axes = [];
  for (const a of axesIn) {
    if (!/^[a-z0-9][a-z0-9_-]{0,29}$/.test(a?.key ?? "") || !String(a.label ?? "").trim() || axes.some((x) => x.key === a.key)) throw new ApiError("invalid_axes");
    const values = [];
    for (const id of list) {
      const label = String(a.labels?.[id] ?? "").trim();
      if (!label || label.length > 40 || !slug(label)) throw new ApiError("invalid_label");
      if (!values.some((v) => v.id === slug(label))) values.push({ id: slug(label), label });
    }
    axes.push({ key: a.key, label: String(a.label).trim(), display: "button", values });
  }
  const choices = list.map((id) => Object.fromEntries(axesIn.map((a) => [a.key, slug(a.labels[id])])));
  const keys = choices.map((c) => comboKey(axes, c));
  if (new Set(keys).size !== keys.length) throw new ApiError("duplicate_combination");
  const target = items[0];
  const merge = { id: `m${++bill.seq}`, itemId: target.id, name, count: list.length, createdAt: clockNow().toISOString(), expiresAt: new Date(clockNow().getTime() + 24 * 3600 * 1000).toISOString(), undone: false,
    snapshot: { name: target.name, options: bill.options.get(target.id) ?? null, sources: items.slice(1).map((i) => ({ id: i.id, visible: i.visible })) }, axes };
  bill.merges = [...(bill.merges ?? []), merge];
  bill.redirects ??= new Map();
  bill.options.set(target.id, { axes, variants: items.map((i, n) => ({ id: `v-${i.id}`, key: keys[n], choice: choices[n], price: i.price, salePrice: i.salePrice != null && i.salePrice < i.price ? i.salePrice : null, stock: i.trackStock ? i.stockCount : null, status: i.availability ?? "available", sku: null, mediaIds: [] })), defaultChoice: null, sizeChartId: null, sizeChartOverride: null });
  target.name = name;
  items.slice(1).forEach((i, n) => { i.visible = false; bill.redirects.set(i.id, { to: target.id, mergeId: merge.id, choice: choices[n + 1] }); });
  return { mergeId: merge.id, itemId: target.id, expiresAt: merge.expiresAt };
};
export const undoMerge = async (mergeId) => {
  writer();
  await wait();
  const m = (bill.merges ?? []).find((x) => x.id === mergeId);
  if (!m) throw new ApiError("merge_not_found");
  if (m.undone) throw new ApiError("already_undone");
  if (clockNow().getTime() > Date.parse(m.expiresAt)) throw new ApiError("merge_expired");
  if (JSON.stringify(bill.options.get(m.itemId)?.axes) !== JSON.stringify(m.axes)) throw new ApiError("merge_edited");
  const target = bill.items.find((i) => i.id === m.itemId);
  target.name = m.snapshot.name;
  if (m.snapshot.options) bill.options.set(m.itemId, m.snapshot.options); else bill.options.delete(m.itemId);
  for (const s of m.snapshot.sources) { const it = bill.items.find((i) => i.id === s.id); if (it) it.visible = s.visible; bill.redirects.delete(s.id); }
  m.undone = true;
  return { itemId: m.itemId, restored: m.count };
};
export const listRecentMerges = async () => {
  signedIn();
  await wait();
  return copy((bill.merges ?? []).filter((m) => !m.undone && Date.parse(m.expiresAt) > clockNow().getTime()).map(({ id, itemId, name, count, createdAt, expiresAt }) => ({ id, itemId, name, count, createdAt, expiresAt })).reverse());
};
export const confirmPrices = async () => { writer(); await wait(); state.priceConfirmedAt = new Date().toISOString(); return 0; };
export const pauseListing = async (pause) => {
  writer();
  await wait();
  const from = pause ? "live" : "paused";
  if (state.business.status !== from) throw new ApiError("invalid_status");
  state.business.status = pause ? "paused" : "live";
  if (bill.business) bill.business.status = state.business.status;
  return state.business.status;
};
export const requestDeletion = async (name) => {
  writer();
  await wait();
  if (state.business.status === "deletion_requested") throw new ApiError("already_requested");
  if (String(name).trim().toLowerCase() !== state.business.name.toLowerCase()) throw new ApiError("name_mismatch");
  // A request, not a delete: the shop is hidden at once and admin decides (seller_request_deletion, migration 0169).
  state.deletionPrevStatus = state.business.status;
  state.business.status = "deletion_requested";
  if (bill.business) bill.business.status = state.business.status;
};
export const cancelDeletion = async () => {
  writer();
  await wait();
  if (state.business.status !== "deletion_requested") throw new ApiError("nothing_to_cancel");
  state.business.status = state.deletionPrevStatus ?? "paused";
  state.deletionPrevStatus = null;
  if (bill.business) bill.business.status = state.business.status;
};
export const catalogStats = async () => {
  signedIn();
  await wait();
  const now = clockNow().getTime();
  const rows = enrichItems(bill.items, bill.signals, { now });
  const c = computeStats(rows);
  return {
    total: c.total, visible: rows.filter((i) => i.visibility === "showing").length, hidden: rows.filter((i) => !i.visible).length,
    hidden_by_me: c.hidden_me, hidden_by_admin: c.hidden_admin, drafts: c.draft, available: c.available, out_of_stock: c.out_of_stock,
    limited_stock: c.limited_stock, unavailable: rows.filter((i) => i.availability === "unavailable").length, by_appointment: c.by_appointment,
    seasonal: c.seasonal, coming_soon: c.coming_soon, low_stock: c.low_stock, without_photo: c.no_photo, stale_prices: c.stale_price,
    reported: c.reported, flagged: c.flagged, items_limit: null, open_flags: 0, unread_messages: 0,
  };
};
export const itemSignals = async () => { signedIn(); await wait(); return copy(bill.signals); };
export const finalizeMedia = async () => { signedIn(); throw new ApiError("not_implemented"); };
const demoDurations = new Map();
const noteUpload = (item, path) => {
  demoOrder.set(item.id, [...sequence(item).map((m) => m.path), path]);
};
const checkpoint = (signal) => { if (signal?.aborted) throw new ApiError("upload_cancelled"); };
export const uploadItemPhoto = async (itemId, file, { signal, onProgress } = {}) => {
  signedIn();
  checkpoint(signal);
  onProgress?.(null, "preparing");
  await wait();
  checkpoint(signal);
  onProgress?.(0.5, "uploading");
  onProgress?.(1, "finishing");
  const item = bill.items.find((i) => i.id === itemId && !i.removedByAdmin);
  if (!item) throw new ApiError("item_not_found");
  if (item.imagePaths.length >= (bill.business.planKey === "premium" ? 15 : 7)) throw new ApiError("photo_limit");
  const path = typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : `mock/${itemId}/${++bill.seq}.webp`;
  noteUpload(item, path);
  item.imagePaths.push(path);
  item.imageCount = item.imagePaths.length;
  return { path };
};
// ---- 3D views (migration 0101), kept in memory per item ---------------------------------------------------------
const media3d = () => (bill.media3d ??= new Map());
const rows3d = (itemId) => media3d().get(itemId) ?? [];
const ROLE_RULE = { "model-glb": "model", "spin-frame": "spin", poster: "poster" };
export const getItemMedia3d = async (itemId) => {
  signedIn();
  await wait();
  if (!bill.items.some((i) => i.id === itemId)) throw new ApiError("item_not_found");
  const media = rows3d(itemId);
  return { media3d: copy(media), issues: view3dIssues(media), hasView: hasView3d(media), limits: { modelMaxBytes: MEDIA3D.modelMaxBytes, spinMinFrames: MEDIA3D.spinMinFrames, spinMaxFrames: MEDIA3D.spinMaxFrames, maxRows: MEDIA3D.maxRowsPerItem } };
};
export const uploadMedia3d = async (itemId, { role, file, optionIds = [], position }, { signal, onProgress } = {}) => {
  signedIn();
  checkpoint(signal);
  onProgress?.(null, "preparing");
  if (!bill.items.some((i) => i.id === itemId)) throw new ApiError("item_not_found");
  const type = role === "model-glb" ? "glb" : file?.type;
  const ticket = checkTicketRequest({ kind: role, type, size: file?.size });
  if (!ticket.ok) throw new ApiError(ticket.error === "too_large" ? "model_too_large" : ticket.error);
  const scope = checkOptionIds(role, optionIds);
  if (!scope.ok) throw new ApiError(scope.error);
  if (role === "model-glb") {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const seen = inspectGlb(bytes);
    if (!seen.ok) throw new ApiError(seen.reason === "too_large" ? "model_too_large" : seen.reason);
  }
  await wait();
  checkpoint(signal);
  onProgress?.(0.5, "uploading");
  const list = media3d().get(itemId) ?? [];
  const at = scope.ids[0] ?? "";
  const same = (r) => (r.optionIds?.[0] ?? "") === at;
  let next = list;
  if (role !== "spin-frame") next = list.filter((r) => !(r.role === role && same(r))); // a model or a poster replaces the one in its scope
  if (role === "spin-frame" && list.filter((r) => r.role === role && same(r)).length >= MEDIA3D.spinMaxFrames) throw new ApiError("media3d_limit");
  const path = `mock/${itemId}/${role}-${++bill.seq}`;
  // The demo keeps no files: a picture is shown from the browser's own copy, so the spin and the poster look real in mock mode.
  let url = null;
  try { url = role !== "model-glb" && typeof URL !== "undefined" && URL.createObjectURL ? URL.createObjectURL(file) : null; } catch { url = null; }
  next = [...next, { id: `m3-${bill.seq}`, path, role, sort: position ?? next.filter((r) => r.role === role).length, optionIds: scope.ids, size: file.size, width: null, height: null, ...(url && { url }) }];
  media3d().set(itemId, next);
  onProgress?.(1, "finishing");
  return { path };
};
export const reorderSpinFrames = async (itemId, { optionId = "", paths }) => {
  writer();
  await wait();
  const list = rows3d(itemId);
  const frames = list.filter((r) => r.role === "spin-frame" && (r.optionIds?.[0] ?? "") === (optionId ?? ""));
  if (!Array.isArray(paths) || paths.length !== frames.length || new Set(paths).size !== paths.length || !paths.every((p) => frames.some((f) => f.path === p))) throw new ApiError("invalid_order");
  media3d().set(itemId, list.map((r) => (paths.includes(r.path) ? { ...r, sort: paths.indexOf(r.path) } : r)));
  return { updated: paths.length };
};
export const removeMedia3d = async (path) => {
  signedIn();
  await wait();
  for (const [itemId, list] of media3d()) media3d().set(itemId, list.filter((r) => r.path !== path));
};
export const removeItemPhoto = async (path) => {
  signedIn();
  await wait();
  const item = bill.items.find((i) => i.imagePaths.includes(path));
  if (!item) return;
  item.imagePaths = item.imagePaths.filter((p) => p !== path);
  item.imageCount = item.imagePaths.length;
};
// Demo videos live in memory, per item. The real API reads them from item_media.
const demoVideos = new Map();
// DEPRECATED: use listItemMedia.
export const listItemVideos = async (itemId) => { signedIn(); await wait(); return [...(demoVideos.get(itemId) ?? [])]; };
export const uploadItemVideo = async (itemId, file, opts = {}) => {
  const { signal, onProgress } = opts;
  signedIn();
  checkpoint(signal);
  onProgress?.(null, "preparing");
  await wait();
  checkpoint(signal);
  onProgress?.(1, "finishing");
  const item = bill.items.find((i) => i.id === itemId && !i.removedByAdmin);
  if (!item) throw new ApiError("item_not_found");
  if (!["video/mp4", "video/webm"].includes(file?.type)) throw new ApiError("video_unsupported");
  if (file.size > 25 * 1024 * 1024) throw new ApiError("video_too_large");
  const list = demoVideos.get(itemId) ?? [];
  if (list.length >= (bill.business.planKey === "premium" ? 3 : 1)) throw new ApiError("video_limit");
  const path = typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : `mock/${itemId}/${++bill.seq}.mp4`;
  noteUpload(item, path);
  demoVideos.set(itemId, [...list, path]);
  if (opts?.durationSec > 0) demoDurations.set(path, opts.durationSec);
  item.hasVideo = true;
  return { path };
};
export const removeItemVideo = async (path) => {
  signedIn();
  await wait();
  for (const [itemId, list] of demoVideos) {
    if (!list.includes(path)) continue;
    const next = list.filter((p) => p !== path);
    demoVideos.set(itemId, next);
    const item = bill.items.find((i) => i.id === itemId);
    if (item) item.hasVideo = next.length > 0;
  }
};
// DEPRECATED: use reorderItemMedia.
export const reorderItemPhotos = async (itemId, paths) => {
  signedIn();
  await wait();
  const item = bill.items.find((i) => i.id === itemId && !i.removedByAdmin);
  if (!item) throw new ApiError("item_not_found");
  if (!Array.isArray(paths) || paths.length === 0) throw new ApiError("no_items");
  const known = paths.filter((p) => item.imagePaths.includes(p));
  item.imagePaths = [...known, ...item.imagePaths.filter((p) => !known.includes(p))];
  return known.length;
};
// One ordered sequence per item, as the database keeps it. Photos and videos are added to the end; the first photo is the cover.
const demoOrder = new Map();
const sequence = (item) => {
  const have = [...item.imagePaths.map((path) => ({ path, kind: "image" })), ...(demoVideos.get(item.id) ?? []).map((path) => ({ path, kind: "video" }))];
  const wanted = demoOrder.get(item.id) ?? [];
  const known = new Map(have.map((m) => [m.path, m]));
  const ordered = [...wanted.filter((p) => known.has(p)), ...have.map((m) => m.path).filter((p) => !wanted.includes(p))];
  demoOrder.set(item.id, ordered);
  return ordered.map((path, sort) => ({ ...known.get(path), sort }));
};
const mediaLimitsFor = (item, seq) => ({
  photos: { used: seq.filter((m) => m.kind === "image").length, max: bill.business.planKey === "premium" ? 15 : 7 },
  videos: { used: seq.filter((m) => m.kind === "video").length, max: bill.business.planKey === "premium" ? 3 : 1 },
});
const mediaUuid = (path) => {
  let h = 0;
  for (const c of String(path)) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  const hex = (h.toString(16).padStart(8, "0") + "0".repeat(24)).slice(0, 32).split("");
  hex[12] = "4";
  hex[16] = "8";
  return `${hex.slice(0, 8).join("")}-${hex.slice(8, 12).join("")}-${hex.slice(12, 16).join("")}-${hex.slice(16, 20).join("")}-${hex.slice(20, 32).join("")}`;
};
export const getItemMedia = async (itemId) => {
  signedIn();
  await wait();
  const item = bill.items.find((i) => i.id === itemId);
  if (!item) throw new ApiError("item_not_found");
  const seq = sequence(item);
  return { media: seq.map((m) => ({ id: mediaUuid(m.path), path: m.path, kind: m.kind, sort: m.sort, ...(demoDurations.has(m.path) ? { duration: demoDurations.get(m.path) } : {}) })), cover: seq.find((m) => m.kind === "image")?.path ?? null, limits: mediaLimitsFor(item, seq) };
};
// The server also lists the explicit "Other" type (migration 0141): a real type that means none of the others fits.
const withWorksWith = (payload) => {
  payload.types.forEach((t) => {
    if (WORKS_WITH_TYPES[t.id]) t.worksWith = { partners: WORKS_WITH_TYPES[t.id] };
  });
  return payload;
};
export const sellerProductTypes = async () => {
  const payload = withWorksWith(structuredClone(sellerProductTypesPayload()));
  payload.types.push({ id: OTHER_TYPE_ID, slug: OTHER_TYPE_ID, name: "Other", kind: "good", departmentId: null, categoryIds: [], quantityMode: "units", axes: [], specRows: [] });
  return payload;
};
export const sellerRequestType = async () => crypto.randomUUID();
export const getMediaLimits = async () => {
  signedIn();
  await wait();
  const premium = bill.business.planKey === "premium";
  return { photos: { used: 0, max: premium ? 15 : 7 }, videos: { used: 0, max: premium ? 3 : 1 } };
};
export const listItemMedia = async (itemId) => (await getItemMedia(itemId)).media;
export const getItemMediaLimits = async (itemId) => (await getItemMedia(itemId)).limits;
export const reorderItemMedia = async (itemId, paths) => {
  signedIn();
  await wait();
  const item = bill.items.find((i) => i.id === itemId && !i.removedByAdmin);
  if (!item) throw new ApiError("item_not_found");
  if (!Array.isArray(paths)) throw new ApiError("no_items");
  const have = sequence(item).map((m) => m.path);
  if (new Set(paths).size !== paths.length) throw new ApiError("duplicate_path");
  if (paths.some((p) => !have.includes(p))) throw new ApiError("path_not_found");
  if (paths.length !== have.length) throw new ApiError("order_incomplete");
  const before = have.join("\n");
  demoOrder.set(itemId, [...paths]);
  const seq = sequence(item);
  item.imagePaths = seq.filter((m) => m.kind === "image").map((m) => m.path);
  return { updated: before === paths.join("\n") ? 0 : paths.filter((p, i) => have[i] !== p).length, cover: seq.find((m) => m.kind === "image")?.path ?? null };
};
const SHOP_KINDS = ["logo", "cover"];
export const uploadShopImage = async (kind, blob) => {
  signedIn();
  await wait();
  if (!SHOP_KINDS.includes(kind)) throw new ApiError("invalid_kind");
  if (![ "image/jpeg", "image/png", "image/webp" ].includes(blob?.type)) throw new ApiError("unsupported_type");
  const path = typeof URL.createObjectURL === "function" ? URL.createObjectURL(blob) : `mock/${kind}-${++bill.seq}.webp`;
  bill.business[`${kind}Path`] = path;
  state.business[`${kind}_path`] = path;
  return { path };
};
export const removeShopImage = async (kind) => {
  signedIn();
  await wait();
  if (!SHOP_KINDS.includes(kind)) throw new ApiError("invalid_kind");
  bill.business[`${kind}Path`] = null;
  state.business[`${kind}_path`] = null;
};
export const exportData = async () => { signedIn(); await wait(); return { business: { ...state.business } }; };

// ---------------------------------------------------------------------------
// Subscription, payments, notifications and questions (in memory, same rules as the database)
// ---------------------------------------------------------------------------
const CATEGORIES = {
  barber: { id: "barber", name: "Barber", group: "Beauty", prices: { standard: 500, premium: 1500 } },
  salon: { id: "salon", name: "Salon", group: "Beauty", prices: { standard: 800, premium: 2000 } },
  barbershop: { id: "barbershop", name: "Barbershop", group: "Beauty", prices: { standard: 500, premium: 1500 } },
  "salon-beauty": { id: "salon-beauty", name: "Hair and beauty", group: "Beauty", prices: { standard: 800, premium: 2000 } },
  "gym-fitness": { id: "gym-fitness", name: "Fitness club", group: "Fitness", prices: { standard: 1000, premium: 2500 } },
  kiosk: { id: "kiosk", name: "Kiosk", group: "Retail", prices: { standard: 300, premium: 900 } },
  bakery: { id: "bakery", name: "Bakery", group: "Food and drink", prices: { standard: 500, premium: 1100 } },
};
const FEATURES = {
  standard: { Visibility: ["Listed in category lists and search"], Catalog: ["Unlimited items", "Up to 7 photos and 1 video per item", "Up to 5 FAQs"], Support: ["Standard support"] },
  premium: { Visibility: ["Featured badge on shop card", "Priority placement in lists and search"], Catalog: ["Unlimited items", "Up to 15 photos and 3 videos per item", "Up to 20 FAQs"], Promotions: ["Unlimited active offers", "Announcement banner"], Support: ["Priority review and support"] },
};
const ISO = (ms) => new Date(ms).toISOString();
const DAY = 86_400_000;

const bill = { options: new Map(), items: [], flash: [], offers: [], exceptions: [], business: null, payments: [], messages: [], questions: [], changes: [], usedCodes: new Set(), paybill: null, application: null, listeners: new Set(), seq: 0, now: null };
// ---- Settings, help and onboarding (mirror the live functions) ----
export const getBusinessFacts = async () => {
  signedIn();
  await wait();
  const b = bill.business;
  return { id: b.id, seller_id: DEMO.sellerId, name: b.name, status: b.status, plan_key: b.planKey, category_id: b.categoryId, phone: b.phone ?? DEMO.phone, whatsapp: b.whatsapp ?? null, email: b.loginEmail ?? null, logo_path: b.logoPath ?? null, cover_path: b.coverPath ?? null, county: "Kisumu", town: "Maseno", address: b.address ?? "Main Street", lat: b.lat ?? null, lng: b.lng, delivers: b.delivers ?? null, delivery_area: b.deliveryArea ?? null, currency: b.currency ?? "KES", country: b.country ?? "KE" };
};
export const getSettings = async () => { signedIn(); await wait(); return resolveSettings(state.settings); };

const SETTINGS_KEYS = ["idle_minutes", "appearance", "notifications", "catalog", "messaging", "business", "onboarding"];
export const saveSettings = async (patch) => {
  writer();
  await wait();
  if (patch === null || typeof patch !== "object" || Array.isArray(patch)) throw new ApiError("invalid_patch");
  const bad = Object.keys(patch).find((k) => !SETTINGS_KEYS.includes(k));
  if (bad) throw new ApiError("field_not_allowed", `field_not_allowed:${bad}`);
  if (patch.business?.announcement?.enabled === true && bill.business.planKey !== "premium") throw new ApiError("premium_only");
  for (const key of CRITICAL_EVENTS) if (patch.notifications?.events?.[key]?.in_app === false) throw new ApiError("critical_in_app_required");
  state.settings = mergeSettings(state.settings, patch);
  return resolveSettings(state.settings);
};
export const loginHistory = async () => { signedIn(); await wait(); return summarizeLogins(state.logins); };
export const signOutOthers = async () => {
  writer();
  await wait();
  const n = state.others;
  state.others = 0;
  return { ok: true, signedOut: n };
};
export const supportContacts = async () => {
  signedIn();
  await wait();
  return { whatsapp: "+254700000111", phone: "+254700000222", email: "support@epicmkt.test", hours: "Mon to Sat, 8am to 6pm" };
};

export const clockNow = () => (bill.now ? new Date(bill.now) : new Date());

function resetBilling() {
  const now = Date.now();
  bill.seq = 0;
  bill.media3d = new Map();   // itemId -> 3D rows (migration 0101)
  bill.variantTiers = new Map();   // itemId -> [{ choice, tiers }] (a combination's own quantity prices)
  bill.values = [];           // open values dictionary (migration 0090): { id, kind, key, label, status, hex, tags, mergedInto }
  bill.valueLinks = new Map(); // itemId -> [{ slot, valueId }]
  bill.customSizes = new Map(); // itemId -> the made-to-measure config (migration 0125)
  bill.guides = new Map();    // itemId -> { unit, columns, rows } the seller's own size guide (migration 0103)
  bill.options = new Map();   // itemId -> { axes, variants, sizeChartId, sizeChartOverride } (migration 0084: option_axes, item_variants, size_chart_*)
  bill.now = null;
  bill.gallery = [];
  bill.staff = [];
  bill.slots = [];
  bill.listeners = new Set();
  bill.usedCodes = new Set(["OTHERBIZ01"]);
  bill.intent = null;
  bill.paybill = { type: "paybill", number: "247247", name: "EpicMKT Ltd" };
  bill.application = { referenceNo: "EPM-2026-ABC234", priceAtSubmission: 450 };
  bill.business = { id: "biz-1", sellerId: DEMO.sellerId, name: DEMO.name, currency: "KES", country: "KE", status: "live", planKey: "standard", categoryId: "barber", paidUntil: ISO(now + 20 * DAY), verificationLevel: "verified", announcement: null, creditKes: 0, strikes: 0, statusReason: null, phone: DEMO.phone, whatsapp: DEMO.phone, loginEmail: null, loginEmailVerified: false, mustChangePassword: false, passwordChangedAt: null, lat: -0.09, lng: 34.6, address: "Main Street" };
  bill.payments = [
    { id: "pay-1", businessId: "biz-1", amount: 500, kind: "renewal", status: "confirmed", mpesaCode: "QA11BB22CC", planKey: "standard", categoryId: "barber", accountRef: DEMO.sellerId, confirmedVia: "admin", declineReason: null, receiptNo: "EPM-R-2026-000001", periodStart: "2026-08-20", periodEnd: "2026-09-20", submittedAt: ISO(now - 50 * DAY), confirmedAt: ISO(now - 49 * DAY), createdAt: ISO(now - 50 * DAY) },
  ];
  bill.messages = [
    { id: "m1", kind: "approval", subject: "Your listing is live", body: "Your business has been approved.", data: {}, readAt: null, createdAt: ISO(now - 3 * DAY) },
    { id: "m2", kind: "report", subject: "Wrong price reported", body: "A customer reported wrong price on \"Fade cut\". Please check your listing.", data: {}, readAt: null, createdAt: ISO(now - 2 * DAY) },
    { id: "m3", kind: "reminder", subject: "Your listing expires in 7 days", body: "Renew before then to stay visible.", data: { days_left: 7 }, readAt: ISO(now - DAY), createdAt: ISO(now - DAY) },
  ];
  bill.questions = [
    { id: "q1", message: "Please send a photo of your price list.", dueAt: ISO(now + 3 * DAY), status: "open", reply: null, repliedAt: null, itemId: "i1", faqId: null, createdAt: ISO(now - DAY), attachments: [], item: { id: "i1", name: "Fade cut" }, faq: null },
    { id: "q2", message: "Is delivery really free?", dueAt: null, status: "open", reply: null, repliedAt: null, itemId: null, faqId: "f1", createdAt: ISO(now - 2 * DAY), attachments: [], item: null, faq: { id: "f1", question: "Do you deliver?" } },
    { id: "q3", message: "Old question", dueAt: null, status: "resolved", reply: "Done", repliedAt: ISO(now - 20 * DAY), itemId: null, faqId: null, createdAt: ISO(now - 30 * DAY), attachments: [{ id: "a1", name: "receipt.pdf", mime: "application/pdf", size: 52000, status: "ready" }], item: null, faq: null },
  ];
  bill.changes = [];
  bill.exceptions = [];
  const mk = (n, id, name, price, priceType, availability, visible, extra = {}) => ({
    id, name, price, priceType, availability, visible, hiddenByAdmin: false,
    description: "", section: null, priceMax: null, unit: null, salePrice: null, stockCount: null, trackStock: false, lowStockThreshold: 3, showStockCount: false,
    availableFrom: null, season: null, draft: false, sort: n, removedByAdmin: false, adminHideReason: null, tags: [], badge: null, variants: [], specs: [],
    brand: null, shortDescription: null, packSize: null, terms: null, includes: [], highlights: [], productTypeId: "other",
    priceConfirmedAt: ISO(now - 5 * DAY), createdAt: ISO(now - (60 - n) * DAY), updatedAt: ISO(now - (30 - n) * DAY), imageCount: 1, imagePaths: [`demo/${id}.webp`], hasVideo: false, ...extra,
  });
  bill.items = [
    mk(1, "it-fade", "Fade cut", 500, "fixed", "available", true, { section: "Haircuts", tags: ["barber", "fade"], description: "A clean fade finished with a hot towel and styling." }),
    mk(2, "it-beard", "Beard trim", 300, "fixed", "available", true, { section: "Haircuts", salePrice: 250 }),
    mk(3, "it-dye", "Hair dye", 1200, "from", "available", true, { section: "Colour", imageCount: 0, imagePaths: [] }),
    mk(4, "it-gel", "Styling gel", 400, "fixed", "out_of_stock", true, { section: "Products", trackStock: true, stockCount: 0, priceConfirmedAt: ISO(now - 200 * DAY) }),
    mk(5, "it-old", "Old special", 250, "fixed", "available", false, { section: "Haircuts", productTypeId: null }),
    mk(6, "it-quote", "Wedding package", null, "contact", "available", true),
  ];
  bill.signals = [];
  bill.views = [];
  bill.flash = [];
  bill.offers = [];
}
resetBilling();

const emit = (table, type = "UPDATE", row = {}) => bill.listeners.forEach((l) => l.tables.includes(table) && l.fn({ table, type, row }));
const copy = (v) => JSON.parse(JSON.stringify(v));
const priceOf = (cat, plan) => CATEGORIES[cat]?.prices?.[plan] ?? null;
const nairobiDay = (d) => dayOf(d);
const businessForInstructions = () => ({
  sellerId: bill.business.sellerId, planKey: bill.business.planKey, categoryId: bill.business.categoryId, paidUntil: bill.business.paidUntil,
  hasConfirmedPayment: bill.payments.some((p) => p.status === "confirmed"),
});
// How many renewal months can be added now (the server's 12-months-ahead limit), and where they start.
const renewalNow = () => renewalPlan({ paidUntil: bill.business.paidUntil, graceDays: bill.business.graceDays ?? 1, now: clockNow(), maxMonths: 12 });
const instructionsFor = (args = {}) => {
  try {
    return buildPaymentInstructions({ business: businessForInstructions(), application: bill.application, priceOf, setting: bill.paybill, now: clockNow(), ...args });
  } catch (e) {
    throw new ApiError(e.code ?? "request_failed");
  }
};
const post = (kind, subject, body, data = {}, dedupe = null) => {
  if (dedupe && bill.messages.some((m) => m.dedupe === dedupe)) return;
  const m = { id: `m${++bill.seq + 100}`, kind, subject, body, data, readAt: null, createdAt: clockNow().toISOString(), dedupe };
  bill.messages.unshift(m);
  emit("messages", "INSERT", m);
};

export const getSubscription = async () => {
  signedIn();
  await wait();
  const cat = CATEGORIES[bill.business.categoryId];
  return {
    business: { ...copy(bill.business), categoryName: cat.name },
    plans: Object.fromEntries(["standard", "premium"].map((k) => [k, {
      price: cat.prices[k], itemsLimit: null, badge: k === "premium" ? "Best value" : null,
      topBenefits: k === "premium" ? ["Featured badge", "Priority placement", "Unlimited offers"] : ["Listed in search", "Unlimited items", "Standard support"],
      features: Object.fromEntries(Object.entries(FEATURES[k]).map(([g, list]) => [g, list])),
    }])),
    limits: { standard: { photosPerItem: 7, videosPerItem: 1, faqs: 5, activeOffers: 8, options: { axes: 3, values: 20, variants: 60 } }, premium: { photosPerItem: 15, videosPerItem: 3, faqs: 20, activeOffers: null, options: { axes: 3, values: 40, variants: 200 } } },
  };
};
export const getPaymentInstructions = async ({ purpose = null, targetPlan = null, category = null } = {}) => {
  signedIn();
  await wait();
  const r = instructionsFor({ purpose, targetPlan, category });
  const credit = bill.business.creditKes ?? 0;
  const cat = CATEGORIES[bill.business.categoryId];
  return { ...r, creditKes: credit, amountDue: Math.max(r.amount + (r.switchKes ?? 0) - credit, 0), maxPrepayMonths: 12, hasOpenSubmission: bill.payments.some((p) => p.status === "submitted"),
    stk: !!r.configured && bill.paybill?.stk !== false, phone: bill.business?.phone ?? DEMO.phone,
    planChoices: bill.noPlanChoice ? null : Object.fromEntries(Object.entries(cat.prices).filter(([, v]) => v > 0)), currentPlan: bill.business.planKey };
};
// Spend credit on an upgrade or category change: a confirmed payment funded from credit (the server does the same).
const spendCredit = (q, changeId = null) => {
  bill.business.creditKes -= q.amount;
  const row = {
    id: `pay-${++bill.seq + 1}`, businessId: bill.business.id, amount: q.amount, kind: q.purpose, status: "submitted", mpesaCode: null,
    planKey: q.planKey, categoryId: q.categoryId, accountRef: q.account, confirmedVia: null, declineReason: null, receiptNo: null,
    periodStart: null, periodEnd: null, months: 1, submittedAt: clockNow().toISOString(), confirmedAt: null, createdAt: clockNow().toISOString(), changeId,
  };
  bill.payments.unshift(row);
  __mock.confirmPayment(row.id, "auto");
  return { outcome: "applied", payment_id: row.id };
};
export const applyCredit = async ({ purpose = null, targetPlan = null, category = null, changeId = null } = {}) => {
  signedIn();
  await wait();
  const q = instructionsFor({ purpose, targetPlan, category });
  if (q.amount <= 0) throw new ApiError("nothing_to_pay");
  if ((bill.business.creditKes ?? 0) < q.amount + (q.switchKes ?? 0)) throw new ApiError("not_enough_credit");
  if (q.purpose === "renewal" && q.planKey !== bill.business.planKey) bill.intent = { purpose: "plan_switch", targetPlan: q.planKey };
  if (q.purpose === "category_change" && !bill.changes.some((c) => c.id === changeId && c.status === "pending" && c.newValue === category)) throw new ApiError("change_not_found");
  if (q.purpose === "first" || q.purpose === "renewal") return __mock.autoPay(0);
  return spendCredit(q, changeId);
};
export const setPaymentIntent = async ({ purpose = null, targetPlan = null, category = null, changeId = null } = {}) => {
  signedIn();
  const switching = (purpose ?? "renewal") === "renewal" && targetPlan && targetPlan !== bill.business.planKey && bill.business.paidUntil;
  bill.intent = purpose === "upgrade" || purpose === "category_change" ? { purpose, targetPlan, category, changeId }
    : switching ? { purpose: "plan_switch", targetPlan } : null;
};
// M-Pesa "Pay now" (demo). The prompt "is answered" on the third status check: a phone ending in 0 cancels, any other pays.
const stkRequests = new Map();
const stkPhoneOf = (p) => { const m = String(p ?? "").replace(/[^0-9+]/g, "").match(/^(?:\+?254|0)?([71][0-9]{8})$/); return m ? `254${m[1]}` : null; };
const stkOut = ({ checks: _c, intent: _i, ...r }) => copy(r);
export const startStkPayment = async ({ phone, months = 1, purpose = null, targetPlan = null, category = null, changeId = null } = {}) => {
  signedIn();
  await wait();
  const normalized = stkPhoneOf(phone);
  if (!normalized) throw new ApiError("invalid_phone", "Enter a Safaricom M-Pesa number, like 0712 345 678.");
  const q = instructionsFor({ purpose, targetPlan, category });
  const credit = bill.business.creditKes ?? 0;
  const prepay = q.purpose === "first" || q.purpose === "renewal";
  const allowed = prepay ? renewalNow().allowed : 1;
  if (allowed < 1) throw new ApiError("paid_ahead", "You are already paid ahead for the most allowed, 12 months.");
  const n = prepay ? Math.min(Math.max(1, Number(months) || 1), allowed) : 1;
  const amount = Math.ceil(q.amount * n + (prepay ? q.switchKes ?? 0 : 0) - credit);
  if (amount <= 0) throw new ApiError("use_credit", "Your credit already covers this. Use the credit instead.");
  const r = { id: `stk-${++bill.seq}`, status: "pending", message: "A payment request is on your phone. Enter your M-Pesa PIN there to pay.", amount, months: n, phone: normalized,
    account: bill.business.sellerId, purpose: q.purpose, checks: 0,
    intent: q.purpose === "upgrade" || q.purpose === "category_change" ? { purpose: q.purpose, targetPlan, category, changeId }
      : q.purpose === "renewal" && q.planKey !== bill.business.planKey ? { purpose: "plan_switch", targetPlan: q.planKey } : null };
  stkRequests.set(r.id, r);
  return { request: stkOut(r) };
};
export const getStkPayment = async (requestId) => {
  signedIn();
  await wait();
  const r = stkRequests.get(requestId);
  if (!r) throw new ApiError("not_found");
  r.checks += 1;
  if (r.status === "pending" && r.checks >= 3) {
    if (r.phone.endsWith("0")) {
      Object.assign(r, { status: "failed", resultCode: "1032", message: "You cancelled the M-Pesa request. Nothing was charged." });
    } else {
      bill.intent = r.intent;
      const out = __mock.autoPay(r.amount);
      const receipt = bill.payments[0]?.receiptNo ?? null;
      Object.assign(r, { status: "paid", message: "Thank you. Your payment is recorded.", receipt: `SK${String(Date.now()).slice(-8)}`,
        outcome: { outcome: out.outcome, months: out.months ?? null, paidUntil: bill.business.paidUntil ? nairobiDay(bill.business.paidUntil) : null, receiptNo: receipt, credit: out.credit ?? 0 } });
    }
  }
  return { request: stkOut(r) };
};
export const listPayments = async () => { signedIn(); await wait(); return copy(bill.payments); };
export const getReceipt = async (id) => {
  signedIn();
  await wait();
  const p = bill.payments.find((x) => x.id === id && x.status === "confirmed");
  if (!p) throw new ApiError("receipt_not_found");
  return { payment: copy(p), business: { ...copy(bill.business), categoryName: CATEGORIES[bill.business.categoryId].name }, categoryName: CATEGORIES[p.categoryId ?? bill.business.categoryId].name };
};
export const quoteCategoryChange = async (category) => {
  signedIn();
  await wait();
  const next = priceOf(category, bill.business.planKey);
  if (next == null) throw new ApiError("invalid_category");
  const old = priceOf(bill.business.categoryId, bill.business.planKey);
  return { ...categoryChangeQuote({ oldPrice: old, newPrice: next, paidUntil: bill.business.paidUntil, now: clockNow() }), oldMonthlyPrice: old, dearer: next > old,
    listingState: bill.business.paidUntil ? listingState(bill.business.paidUntil, clockNow(), bill.business.graceDays ?? 1) : "none" };
};
export const listCategoryPlans = async () => { signedIn(); await wait(); return copy(Object.values(CATEGORIES)); };

export const requestChange = async (field, value) => {
  writer();
  await wait();
  if (!["name", "category_id", "phone", "town", "pin", "licence"].includes(field)) throw new ApiError("field_not_allowed");
  if (bill.changes.some((c) => c.field === field && c.status === "pending")) throw new ApiError("change_already_pending");
  let extra = { extraDue: 0, newMonthlyPrice: null, appliesFromNextRenewal: true };
  if (field === "category_id") {
    const q = await quoteCategoryChange(value);
    if (q.dearer && listingStateOf() !== "active") throw new ApiError("renew_first");
    extra = { extraDue: q.extraDueNow, newMonthlyPrice: q.newMonthlyPrice, appliesFromNextRenewal: true };
  }
  const row = { id: `c${++bill.seq}`, field, oldValue: null, newValue: String(value), status: "pending", adminNote: null, createdAt: clockNow().toISOString(), ...extra };
  bill.changes.unshift(row);
  return copy(row);
};
const listingStateOf = () => instructionsFor({ purpose: "renewal" }).listingState;
export const cancelChange = async (id) => {
  writer();
  await wait();
  const row = bill.changes.find((c) => c.id === id && c.status === "pending");
  if (!row) throw new ApiError("not_found_or_not_pending");
  row.status = "cancelled";
  return copy(row);
};
export const listChanges = async () => { signedIn(); await wait(); return copy(bill.changes); };

const fillMessage = ({ dedupe, ...m }) => ({
  sender: "system", threadId: m.id, parentId: null, needsReply: false, deliveredAt: null, adminDeliveredAt: null, adminReadAt: null, attachments: [], ...m,
});
export const listMessages = async ({ kinds = null } = {}) => {
  signedIn();
  await wait();
  return copy(bill.messages.filter((m) => !kinds?.length || kinds.includes(m.kind)).map(fillMessage));
};
export const ackDelivered = async () => {
  signedIn();
  let n = 0;
  for (const m of bill.messages) {
    if (m.sender && m.sender !== "seller" && !m.deliveredAt) { m.deliveredAt = clockNow().toISOString(); n += 1; }
  }
  if (n) emit("messages", "UPDATE", {});
  return n;
};
export const sendMessage = async ({ parentId, body, files = [] }) => {
  signedIn();
  await wait();
  const parent = bill.messages.find((m) => m.id === parentId);
  if (!parent) throw new ApiError("message_not_found");
  const thread = bill.messages.filter((m) => (m.threadId ?? m.id) === (parent.threadId ?? parent.id));
  if (!thread.some((m) => m.sender === "admin" && m.needsReply)) throw new ApiError("reply_not_allowed");
  const check = checkProofBatch(files);
  if (check.error) throw new ApiError(check.error, undefined, { file: check.file });
  let text = String(body ?? "").trim();
  if (!text) {
    if (!files.length) throw new ApiError("reply_too_short");
    text = "Sent a file.";
  }
  if (text.length > 2000) throw new ApiError("reply_too_long");
  const attachments = [];
  for (const f of files) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    const bad = inspectProof(bytes, f.type);
    if (bad) throw new ApiError(bad, undefined, { file: f.name });
    attachments.push({ id: `ma${++bill.seq}`, name: f.name, mime: f.type, size: bytes.length, path: `biz-1/${f.name}`, by: "seller" });
  }
  const now = clockNow().toISOString();
  const m = {
    id: `msg${++bill.seq}`, kind: "general", subject: `Re: ${String(parent.subject ?? "Message").replace(/^(Re: )+/, "")}`, body: text, data: {},
    readAt: now, createdAt: now, sender: "seller", threadId: parent.threadId ?? parent.id, parentId, needsReply: false, deliveredAt: now,
    adminDeliveredAt: null, adminReadAt: null, attachments,
  };
  bill.messages.unshift(m);
  emit("messages", "INSERT", m);
  return copy(m);
};
export const openAttachment = async (path) => { signedIn(); return `https://files.invalid/${encodeURIComponent(path)}`; };
export const unreadCount = async () => { signedIn(); return bill.messages.filter((m) => !m.readAt).length; };
export const markRead = async (ids = null) => {
  signedIn();
  await wait();
  let n = 0;
  for (const m of bill.messages) {
    if (!m.readAt && (!ids || ids.includes(m.id))) { m.readAt = clockNow().toISOString(); m.deliveredAt ??= m.readAt; n += 1; }
  }
  if (n) emit("messages", "UPDATE", {});
  return n;
};

export const listQuestions = async () => { signedIn(); await wait(); return copy(bill.questions); };
const pendingUploads = new Map();
export const uploadProofs = async (flagId, files, { alreadyAttached = 0 } = {}) => {
  signedIn();
  await wait();
  const q = bill.questions.find((x) => x.id === flagId);
  if (!q) throw new ApiError("flag_not_found");
  if (q.status !== "open") throw new ApiError("flag_not_open");
  const check = checkProofBatch(files, q.attachments.length);
  if (check.error) throw new ApiError(check.error, undefined, { file: check.file });
  const staged = [];
  for (const f of files) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    const bad = inspectProof(bytes, f.type);
    if (bad) { pendingUploads.delete(flagId); throw new ApiError(bad, undefined, { file: f.name }); }
    staged.push({ id: `a${++bill.seq + 10}`, name: f.name, mime: f.type, size: bytes.length, status: "ready" });
  }
  pendingUploads.set(flagId, staged);
  q.attachments.push(...staged);
  return copy(staged);
};
export const replyFlag = async (id, reply) => {
  signedIn();
  await wait();
  const bad = checkReply(reply);
  if (bad) throw new ApiError(bad);
  const q = bill.questions.find((x) => x.id === id);
  if (!q || q.status !== "open") throw new ApiError("not_found_or_not_open");
  q.reply = String(reply).trim();
  q.status = "replied";
  q.repliedAt = clockNow().toISOString();
  emit("flags", "UPDATE", q);
  return { id: q.id, status: q.status };
};

const FLASH_LIMITS = { standard: { flashSalesConcurrent: 1, flashSalesPerMonth: 3 }, premium: { flashSalesConcurrent: 5, flashSalesPerMonth: 10 } };
const nowMs = () => clockNow().getTime();

const settleFlash = () => {
  const at = nowMs();
  for (const sale of bill.flash) {
    if (sale.status === "scheduled" && Date.parse(sale.startsAt) <= at) sale.status = "live";
    if ((sale.status === "live" || sale.status === "scheduled") && Date.parse(sale.endsAt) <= at) closeFlash(sale, "time");
  }
};
function closeFlash(sale, reason) {
  const at = clockNow().toISOString();
  Object.assign(sale, { status: sale.status === "scheduled" && Date.parse(sale.startsAt) > nowMs() ? "cancelled" : "ended", endedAt: at, endedReason: reason });
  const item = bill.items.find((i) => i.id === sale.itemId);
  if (sale.afterEnd === "unlist" && item && item.visible && (reason === "time" || reason === "seller")) item.visible = false;
  if (reason === "time") post("general", "Flash sale ended", `Your flash sale on "${sale.itemName}" has ended.${sale.afterEnd === "unlist" ? " The item was unlisted as you chose." : ""}`, { flash_sale_id: sale.id }, `flash_end:${sale.id}`);
  emit("flash_sales", "UPDATE", sale);
}
const flashView = (sale) => ({ ...copy(sale), regularPrice: bill.items.find((i) => i.id === sale.itemId)?.price ?? null });
const flashCheckItem = (item) => {
  if (!item) throw new ApiError("item_not_found");
  if (!item.visible || item.hiddenByAdmin || ["out_of_stock", "unavailable"].includes(item.availability)) throw new ApiError("item_unavailable");
  if (!(item.price > 0) || !["fixed", "from"].includes(item.priceType)) throw new ApiError("item_not_discountable");
};

export const getServerTime = async () => ({ now: clockNow().toISOString() });
export const listItems = async () => { signedIn(); await wait(); return copy(bill.items); };
const shopLive = () => bill.business.status === "live" && Boolean(bill.business.paidUntil) && Date.parse(bill.business.paidUntil) > clockNow().getTime();
const inFlashSale = (id) => bill.flash.some((s) => s.itemId === id && ["scheduled", "live"].includes(s.status));
export const getCatalog = async () => {
  signedIn();
  await wait();
  settleFlash();
  return { shop: { slug: "demo-shop", status: bill.business.status, live: shopLive(), planKey: bill.business.planKey, itemsLimit: null }, items: copy(bill.items).map((i) => ({ ...i, inFlashSale: inFlashSale(i.id), hasTiers: tiersStore().has(i.id), hasOptions: (bill.options.get(i.id)?.axes?.length ?? 0) > 0 })).sort((a, b) => a.sort - b.sort) };
};
export const getShopPreview = async () => {
  signedIn();
  await wait();
  settleFlash();
  const cat = await getCatalog();
  const hours = bill.business.hours ?? Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat"].map((d) => [d, ["08:00", "18:00"]]));
  const shop = {
    timezone: bill.business.timezone ?? "Africa/Nairobi",
    currency: bill.business.currency ?? "KES", country: bill.business.country ?? "KE",
    slug: cat.shop.slug, name: bill.business.name, tagline: "Quality you can trust", description: "A demo shop used to preview how customers see your page.",
    planKey: bill.business.planKey, status: bill.business.status, live: cat.shop.live, verified: bill.business.verificationLevel === "verified",
    county: "Kisumu", town: "Maseno", address: "Main Street", lat: -0.09, lng: 34.6, phone: "0712345678", whatsapp: "0712345678",
    socials: { instagram: "demoshop" }, hours, exceptions: bill.exceptions.filter((e) => lastDayOf(e) >= todayNairobi()).map(({ id, date, kind, intervals, note, until, weekdays }) => ({ id, date, kind, intervals, note, ...(kind === "break" ? { until, weekdays } : {}) })), tags: ["demo"], logoPath: bill.business.logoPath ?? null, coverPath: bill.business.coverPath ?? null, categoryName: "Barbershop",
  };
  const flashSales = bill.flash.map(flashView).filter((s) => s.status === "live" && Date.parse(s.startsAt) <= nowMs() && Date.parse(s.endsAt) > nowMs());
  return copy({ shop, items: cat.items.filter((i) => i.visible && !i.draft && !i.hiddenByAdmin && !i.removedByAdmin).sort((a, b) => a.sort - b.sort), flashSales, offers: bill.offers.filter((o) => offerPhase(o, nowMs()) === "live") });
};
// Options and size chart for a save, mirroring item_options_apply: everything is checked first (the real save is one transaction, so a
// refused save changes nothing) and the returned function stores it once the item exists. A key that is absent keeps what is stored.
const planOptions = async (id, f) => {
  const has = f.options !== undefined || f.sizeChartId !== undefined || f.sizeChartOverride !== undefined;
  if (!has) return () => {};
  const prev = (id && bill.options.get(id)) || { axes: [], variants: [], defaultChoice: null, sizeChartId: null, sizeChartOverride: null };
  const next = { ...prev };
  if (f.options !== undefined) {
    const r = storedOptions(f.options);
    if (!r.ok) throw new ApiError(r.error);
    next.axes = r.value.axes;
    next.variants = r.value.variants;
    // The seller's default combination (migration 0088): absent keeps the stored one, null clears it.
    if (r.value.defaultChoice !== undefined) next.defaultChoice = r.value.defaultChoice;
    // The flash guard of the real save covers variant prices too.
    if (id && bill.flash.some((s) => s.itemId === id && ["scheduled", "live"].includes(s.status))) {
      const was = new Map(prev.variants.map((v) => [v.key, v]));
      const now = new Map(r.value.variants.map((v) => [v.key, v]));
      const changed = [...new Set([...was.keys(), ...now.keys()])].some((k) => {
        const a = was.get(k);
        const b = now.get(k);
        return !a || !b ? (a ?? b).price !== null : a.price !== b.price || a.salePrice !== b.salePrice;
      });
      if (changed) throw new ApiError("item_in_flash_sale");
    }
  }
  const charts = await demoSizeCharts();
  if (f.sizeChartId !== undefined) {
    if (f.sizeChartId === null) Object.assign(next, { sizeChartId: null, sizeChartOverride: null });
    else {
      if (!charts.some((c) => c.id === f.sizeChartId)) throw new ApiError("invalid_size_chart");
      Object.assign(next, { sizeChartId: f.sizeChartId, sizeChartOverride: f.sizeChartId === prev.sizeChartId ? prev.sizeChartOverride : null });
    }
  }
  if (f.sizeChartOverride !== undefined) {
    if (f.sizeChartOverride === null) next.sizeChartOverride = null;
    else {
      const chart = charts.find((c) => c.id === next.sizeChartId);
      const r = chart ? cleanSizeChartOverride(chart, f.sizeChartOverride?.rows) : { ok: false };
      if (!r.ok) throw new ApiError("invalid_size_chart");
      next.sizeChartOverride = { rows: r.rows };
    }
  }
  return (itemId) => {
    // Like the foreign key on items.default_variant_id: a default whose combination is no longer sold is cleared.
    const key = next.defaultChoice ? comboKey(next.axes, next.defaultChoice) : null;
    const defaultChoice = key && next.variants.some((v) => v.key === key) ? next.defaultChoice : null;
    bill.options.set(itemId, { ...next, defaultChoice, variants: next.variants.map((v, n) => ({ ...v, id: `${itemId}:${v.key}`, sort: n })) });
  };
};
const DETAIL_KEYS = ["brand", "shortDescription", "packSize", "terms", "includes", "highlights", "specs"];
const gated = new Set();
const GATED = ["productTypeId", "specs", "brand", "packSize", "includes"];
const gateBlockers = (item, axes) => {
  const type = productTypeById(item.productTypeId);
  const filled = type?.specRows?.length ? type : undefined;
  return specIssues({ specs: item.specs ?? [], brand: item.brand ?? null, packSize: item.packSize ?? null, includes: item.includes ?? [], axes: axes ?? [] }, filled).blockers;
};
const refusePublish = (blockers) => { throw new ApiError("publish_blocked", "publish_blocked", { details: JSON.stringify(blockers) }); };
const sent = (f, k) => (k === "specs" ? Array.isArray(f.specs) : f[k] !== undefined);
// Everything a save checks before it writes (the real save is one transaction, so a refused save changes nothing), shared by
// saveItem and checkItem so the two cannot drift. Returns what saveItem needs to write.
const prepareSave = async (id, f) => {
  const fields = { name: f.name, description: f.description ?? "", section: f.section || null, priceType: f.priceType, price: f.price ?? null, priceMax: f.priceMax ?? null, salePrice: f.salePrice ?? null, unit: f.unit || null, availability: f.availability, trackStock: Boolean(f.trackStock), stockCount: f.trackStock ? f.stockCount : null, lowStockThreshold: f.lowStockThreshold ?? 3, showStockCount: Boolean(f.trackStock && f.showStockCount) };
  const details = storedItemDetails(Object.fromEntries(DETAIL_KEYS.filter((k) => sent(f, k)).map((k) => [k, f[k]])));
  if (!details.ok) throw new ApiError("invalid_details");
  Object.assign(fields, details.value);
  if (f.productTypeId !== undefined) fields.productTypeId = f.productTypeId;
  const stored = id ? bill.items.find((i) => i.id === id && !i.removedByAdmin) : null;
  const typeMeasure = sellerProductTypesPayload().types.find((t) => t.id === (f.productTypeId !== undefined ? f.productTypeId : stored?.productTypeId))?.measure ?? null;
  if (f.measureMin !== undefined || f.measureStep !== undefined) {
    const min = f.measureMin ?? null;
    const step = f.measureStep ?? null;
    if (checkItemMeasure({ type: typeMeasure, min, step }).length) throw new ApiError("invalid_item_measure");
    fields.measureMin = min;
    fields.measureStep = step;
  }
  if (typeMeasure && fields.unit && fields.unit !== typeMeasure.unit && fields.unit !== (stored?.unit ?? null)) throw new ApiError("unit_from_type");
  if (f.variants !== undefined) {
    const options = storedVariants(f.variants);
    if (!options.ok) throw new ApiError("invalid_variants");
    fields.variants = options.value;
  }
  if (fields.trackStock) fields.availability = statusFromCount(fields.stockCount, fields.lowStockThreshold);
  if (id && !bill.items.some((i) => i.id === id && !i.removedByAdmin)) throw new ApiError("item_not_found");
  const commitOptions = await planOptions(id, f);
  const prevAxes = (id && bill.options.get(id)?.axes) || [];
  const axes = f.options !== undefined ? storedOptions(f.options).value.axes : prevAxes;
  if (fields.variants?.length && !["fixed", "from"].includes(fields.priceType)) throw new ApiError("invalid_variants");
  let item = null;
  let priceChanged = false;
  if (id) {
    item = bill.items.find((i) => i.id === id && !i.removedByAdmin);
    priceChanged = [item.price, item.priceMax, item.priceType, item.salePrice].join() !== [fields.price, fields.priceMax, fields.priceType, fields.salePrice].join();
    const optionsChanged = fields.variants !== undefined && JSON.stringify(fields.variants) !== JSON.stringify(item.variants ?? []);
    if ((priceChanged || optionsChanged) && bill.flash.some((s) => s.itemId === id && ["scheduled", "live"].includes(s.status))) throw new ApiError("item_in_flash_sale");
  }
  return { fields, commitOptions, item, priceChanged, axes, axesChanged: JSON.stringify(axes) !== JSON.stringify(prevAxes) };
};
// Quantity tiers (migration 0094/0117): priceTiers null clears, an array replaces; they need the price type "from". Checked before anything is written.
const tiersStore = () => (bill.tiers ??= new Map());
// A combination's own quantity prices, by item: [{ choice, tiers }] (migration 0094/0117).
const variantTiersStore = () => (bill.variantTiers ??= new Map());
const rowTiersOf = (f) => (Array.isArray(f?.options?.variants) ? f.options.variants.filter((v) => v && Object.prototype.hasOwnProperty.call(v, "priceTiers")) : []);
const checkTiersIn = (f, priceType, existing) => {
  if (f.priceTiers === undefined && f.priceTierMode === undefined) return null;
  if (f.priceTiers === null) return { clear: true };
  const tiers = f.priceTiers ?? existing?.tiers;
  const mode = f.priceTierMode ?? existing?.mode ?? "whole";
  if (!Array.isArray(tiers) || !validateTiers(tiers, mode).ok) throw new ApiError("invalid_price_tiers");
  if (priceType !== "from") throw new ApiError("tiers_need_from_price");
  return { tiers: copy(tiers), mode };
};
export const getItemTiers = async (id) => {
  signedIn();
  await wait();
  if (!bill.items.some((i) => i.id === id && !i.removedByAdmin)) throw new ApiError("item_not_found");
  const t = tiersStore().get(id);
  return copy({ tiers: t?.tiers ?? null, mode: t?.mode ?? "whole", variants: variantTiersStore().get(id) ?? [] });
};
export const saveItem = async (id, f) => {
  signedIn();
  await wait();
  // A NEW item must say what it is (migration 0141, seller_save_item). Editing an old untyped item is never forced.
  if (!id && !(typeof f?.productTypeId === "string" && f.productTypeId.trim())) throw new ApiError("product_type_required");
  const now = clockNow().toISOString();
  const { fields, commitOptions, item, priceChanged, axes, axesChanged } = await prepareSave(id, f);
  const tiersIn = checkTiersIn(f, fields.priceType, id ? tiersStore().get(id) : null);
  const rowTiers = rowTiersOf(f);
  if (rowTiers.length && fields.priceType !== undefined && fields.priceType !== "from") throw new ApiError("tiers_need_from_price");
  const keepTiers = (itemId) => {
    if (tiersIn?.clear) tiersStore().delete(itemId); else if (tiersIn) tiersStore().set(itemId, tiersIn);
    if (rowTiers.length) {
      const same = (a, b) => JSON.stringify(Object.entries(a ?? {}).sort()) === JSON.stringify(Object.entries(b ?? {}).sort());
      const kept = (variantTiersStore().get(itemId) ?? []).filter((v) => !rowTiers.some((r) => same(r.choice, v.choice)));
      variantTiersStore().set(itemId, [...kept, ...rowTiers.filter((r) => r.priceTiers).map((r) => ({ choice: r.choice, tiers: r.priceTiers }))]);
    }
  };
  if (id) {
    const edited = axesChanged || GATED.some((k) => fields[k] !== undefined && JSON.stringify(fields[k]) !== JSON.stringify(item[k] ?? (k === "productTypeId" ? null : undefined)));
    if (!item.draft && item.visible && edited) {
      const blockers = gateBlockers({ ...item, ...fields }, axes);
      if (blockers.length) refusePublish(blockers);
    }
    if (edited) gated.add(item.id);
    Object.assign(item, fields, { updatedAt: now, priceConfirmedAt: priceChanged ? now : item.priceConfirmedAt });
    commitOptions(id);
    keepTiers(id);
    return id;
  }
  const made = { id: `it-new-${++bill.seq}`, specs: [], brand: null, shortDescription: null, packSize: null, terms: null, includes: [], highlights: [], variants: [], ...fields, visible: false, draft: true, hiddenByAdmin: false, removedByAdmin: false, adminHideReason: null, availableFrom: null, season: null, sort: Math.max(0, ...bill.items.map((i) => i.sort)) + 1, tags: [], badge: null, priceConfirmedAt: now, createdAt: now, updatedAt: now, imageCount: 0, imagePaths: [], hasVideo: false };
  bill.items.push(made);
  gated.add(made.id);
  commitOptions(made.id);
  keepTiers(made.id);
  return made.id;
};
// seller_check_item: the issues a save would raise, without saving. { ok: true, issues: [] } or { ok: false, issues: [{ code }] }.
// Like the database, a call that carries `publish` (true or false) also gets the spec result, the 3D warnings of a saved item, and,
// when publish is true, the spec blockers as `spec_*` issues that make `ok` false. Without `publish` the answer is the plain one.
export const checkItem = async (id, f) => {
  signedIn();
  await wait();
  const name = String(f?.name ?? "").trim();
  let base;
  try {
    if (name.length < 2 || name.length > 120) throw new ApiError("invalid_name");
    await prepareSave(id, f ?? {});
    base = { ok: true, issues: [] };
  } catch (e) {
    if (e instanceof ApiError && e.code !== "unauthorized") base = { ok: false, issues: [{ code: e.code }] };
    else throw e;
  }
  if (!f || f.publish === undefined) return base;
  const publish = f.publish === true || f.publish === "true";
  const old = id ? bill.items.find((i) => i.id === id) : null;
  const pick = (k) => (f[k] !== undefined ? f[k] : old?.[k]);
  const axes = f.options?.axes ?? (id ? bill.options.get(id)?.axes : null) ?? [];
  const type = productTypeById(pick("productTypeId"));
  // Like items.spec_gate_exempt: an item that was live before the rules is not blocked until its gated fields change.
  const grandfathered = Boolean(old) && !gated.has(old.id);
  const spec = specIssues({ specs: pick("specs") ?? [], brand: pick("brand") ?? null, packSize: pick("packSize") ?? null, includes: pick("includes") ?? [], axes }, type?.specRows?.length ? type : undefined, { grandfathered });
  const issues = [...base.issues];
  if (publish) spec.blockers.forEach((b) => issues.push({ code: `spec_${b.code}`, key: b.key, label: b.label, level: b.level, message: b.message }));
  if (old) view3dIssues(rows3d(old.id)).forEach((i) => issues.push({ code: `media3d_${i.code}`, scope: i.scope ?? null, level: "warning" }));
  return { ok: base.ok && (!publish || spec.blockers.length === 0), issues, spec: { ...spec, canSave: true, canPublish: spec.blockers.length === 0, grandfathered } };
};
// The editor's read: like seller_item_options (raw stock counts, no internal keys).
export const getItemOptions = async (id) => {
  signedIn();
  await wait();
  if (!bill.items.some((i) => i.id === id && !i.removedByAdmin)) throw new ApiError("item_not_found");
  const o = bill.options.get(id) ?? { axes: [], variants: [], defaultChoice: null, sizeChartId: null, sizeChartOverride: null };
  const defaultKey = o.defaultChoice ? comboKey(o.axes, o.defaultChoice) : null;
  return copy({
    axes: o.axes,
    variants: o.variants.map((v) => ({ id: v.id, choice: v.choice, price: v.price, salePrice: v.salePrice, stock: v.stock, status: v.status, sku: v.sku, mediaIds: v.mediaIds, specs: v.specs ?? [] })),
    optionAvailability: buildAvailability(o.axes, o.variants),
    defaultVariantId: defaultKey ? (o.variants.find((v) => v.key === defaultKey)?.id ?? null) : null,
    sizeChartId: o.sizeChartId,
    sizeChartOverride: o.sizeChartOverride
  });
};
export const getItemSizeGuide = async (id) => {
  signedIn();
  await wait();
  if (!bill.items.some((i) => i.id === id && !i.removedByAdmin)) throw new ApiError("item_not_found");
  return copy(bill.guides.get(id) ?? null);
};
// Same rules as size_guide_valid in the database: 1..12 columns, 1..60 rows as wide as the columns, no empty text, headers 30 and cells 20 characters.
const guideOk = (g) => {
  const text = (v, max) => typeof v === "string" && v.trim() !== "" && v.length <= max;
  if (!g || typeof g !== "object" || Array.isArray(g)) return false;
  if (Object.keys(g).some((k) => !["unit", "columns", "rows"].includes(k)) || !Array.isArray(g.columns) || !Array.isArray(g.rows)) return false;
  if (g.unit != null && !["cm", "in"].includes(g.unit)) return false;
  if (g.columns.length < 1 || g.columns.length > 12 || !g.columns.every((c) => text(c, 30))) return false;
  if (new Set(g.columns.map((c) => c.trim().toLowerCase())).size !== g.columns.length) return false;
  return g.rows.length >= 1 && g.rows.length <= 60 && g.rows.every((r) => Array.isArray(r) && r.length === g.columns.length && r.every((c) => text(c, 20)));
};
export const saveItemSizeGuide = async (id, guide) => {
  signedIn();
  await wait();
  if (!bill.items.some((i) => i.id === id && !i.removedByAdmin)) throw new ApiError("item_not_found");
  if (guide == null) { bill.guides.delete(id); return true; }
  if (!guideOk(guide)) throw new ApiError("invalid_size_guide");
  bill.guides.set(id, copy(guide));
  return true;
};
// The photo of each "What's included" line (migration 0137): ids of the item's own photos, or null.
export const saveItemIncludeMedia = async (id, list) => {
  writer();
  await wait();
  const item = bill.items.find((i) => i.id === id && !i.removedByAdmin);
  if (!item) throw new ApiError("item_not_found");
  if (list != null && (!Array.isArray(list) || list.length > 50)) throw new ApiError("invalid_details");
  const own = new Set(sequence(item).filter((m) => m.kind === "image").map((m) => mediaUuid(m.path)));
  const clean = (list ?? []).map((x) => (x == null || x === "" ? null : x));
  if (clean.some((x) => x !== null && !own.has(x))) throw new ApiError("invalid_details");
  item.includeMedia = clean.some(Boolean) ? clean : [];
  return copy(item.includeMedia);
};
// Page sections (migration 0138). Extra pictures live in memory per item; the demo keeps no files, so a picture is shown from the browser's
// own copy (an object url), like the 3D pictures above.
const demoExtras = new Map();
const extrasOf = (itemId) => demoExtras.get(itemId) ?? [];
export const listItemExtras = async (itemId) => {
  signedIn();
  await wait();
  if (!bill.items.some((i) => i.id === itemId && !i.removedByAdmin)) throw new ApiError("item_not_found");
  return copy(extrasOf(itemId).map(({ url, ...r }) => ({ ...r, url })));
};
export const uploadItemExtra = async (itemId, file, { signal, onProgress } = {}) => {
  writer();
  checkpoint(signal);
  if (!bill.items.some((i) => i.id === itemId && !i.removedByAdmin)) throw new ApiError("item_not_found");
  const ticket = checkTicketRequest({ kind: "extra-image", type: file?.type, size: file?.size });
  if (!ticket.ok) throw new ApiError(ticket.error);
  if (extrasOf(itemId).length >= MEDIA3D.extrasPerItem) throw new ApiError("extras_limit");
  onProgress?.(0.5, "uploading");
  await wait();
  checkpoint(signal);
  let url = null;
  try { url = typeof URL !== "undefined" && URL.createObjectURL ? URL.createObjectURL(file) : null; } catch { url = null; }
  const id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : mediaUuid(`extra-${++bill.seq}-${Date.now()}`);
  const row = { id, path: `mock/${itemId}/extra-${++bill.seq}`, width: null, height: null, size: file.size, ...(url && { url }) };
  demoExtras.set(itemId, [...extrasOf(itemId), row]);
  onProgress?.(1, "finishing");
  return { path: row.path, id };
};
// Mirrors seller_set_item_page: the same checks and the same error codes; unused extra pictures are dropped afterwards.
export const saveItemPage = async (id, page) => {
  writer();
  await wait();
  const item = bill.items.find((i) => i.id === id && !i.removedByAdmin);
  if (!item) throw new ApiError("item_not_found");
  if (!page || typeof page !== "object") throw new ApiError("invalid_page");
  const extras = new Set(extrasOf(id).map((x) => x.id));
  const photos = new Set(sequence(item).filter((m) => m.kind === "image").map((m) => mediaUuid(m.path)));
  if ("delivery" in page) {
    const d = page.delivery;
    if (d !== null) {
      const again = checkItemDelivery(d);
      if (!again.ok || !again.value || JSON.stringify(again.value) !== JSON.stringify({ ...again.value, ...d })) throw new ApiError("invalid_delivery");
    }
    item.delivery = d === null ? null : copy(d);
  }
  if ("notices" in page) {
    const list = page.notices ?? [];
    const r = checkNotices(list);
    if (!r.ok || r.value.length !== list.length) throw new ApiError("invalid_notices");
    item.notices = r.value;
  }
  if ("worksWith" in page) {
    const r = checkWorksWith(worksWithForm(page.worksWith));
    if (!r.ok) throw new ApiError("invalid_works_with");
    if (r.value && !WORKS_WITH_TYPES[item.productTypeId]) throw new ApiError("feature_off");
    item.worksWith = r.value;
  }
  if ("gallery" in page) {
    const list = page.gallery ?? [];
    const L = PAGE_LIMITS.gallery;
    if (!Array.isArray(list) || list.length > L.rows || new Set(list.map((g) => g?.id)).size !== list.length
      || list.some((g) => !isMediaId(g?.id) || !extras.has(g.id) || String(g.label ?? "").length > L.label || String(g.caption ?? "").length > L.caption)) throw new ApiError("invalid_gallery");
    item.gallery = copy(list);
  }
  if ("brand" in page) {
    let b = page.brand;
    if (b && !b.banner && !(b.cards ?? []).length) b = null;
    const L = PAGE_LIMITS.brand;
    if (b && ((b.banner && !extras.has(b.banner)) || !Array.isArray(b.cards ?? []) || (b.cards ?? []).length > L.cards
      || (b.cards ?? []).some((c) => !extras.has(c?.id) || String(c.caption ?? "").length > L.caption))) throw new ApiError("invalid_brand");
    item.brandPage = b ? copy({ banner: b.banner ?? null, cards: b.cards ?? [] }) : null;
  }
  if ("includeMedia" in page) {
    const list = page.includeMedia ?? [];
    if (!Array.isArray(list) || list.length > 50 || list.some((x) => x !== null && !extras.has(x) && !photos.has(x))) throw new ApiError("invalid_details");
    item.includeMedia = list.some(Boolean) ? [...list] : [];
  }
  const used = new Set([...(item.includeMedia ?? []), ...(item.gallery ?? []).map((g) => g.id), item.brandPage?.banner, ...(item.brandPage?.cards ?? []).map((c) => c.id)].filter(Boolean));
  const before = extrasOf(id);
  demoExtras.set(id, before.filter((x) => used.has(x.id)));
  return { delivery: copy(item.delivery ?? null), notices: copy(item.notices ?? []), worksWith: copy(item.worksWith ?? null), gallery: copy(item.gallery ?? []), brand: copy(item.brandPage ?? null), includeMedia: copy(item.includeMedia ?? []), removed: before.length - extrasOf(id).length };
};
export const getItemCustomSize = async (id) => {
  signedIn();
  await wait();
  if (!bill.items.some((i) => i.id === id && !i.removedByAdmin)) throw new ApiError("item_not_found");
  return copy(bill.customSizes.get(id) ?? null);
};
export const saveItemCustomSize = async (id, config) => {
  signedIn();
  await wait();
  if (!bill.items.some((i) => i.id === id && !i.removedByAdmin)) throw new ApiError("item_not_found");
  if (config == null) { bill.customSizes.delete(id); return true; }
  if (config.enabled !== true || !validateCustomSize(config).ok) throw new ApiError("invalid_custom_size");
  bill.customSizes.set(id, copy(config));
  return true;
};
export const listSizeCharts = async () => {
  signedIn();
  return demoSizeCharts();
};
export const setItemTypes = async (ids, typeId) => {
  signedIn();
  await wait();
  if (!Array.isArray(ids) || ids.length === 0) throw new ApiError("no_items");
  if (ids.length > 500) throw new ApiError("too_many_items");
  if (!typeId) throw new ApiError("unknown_product_type");
  let updated = 0;
  const skipped = [];
  for (const id of new Set(ids)) {
    const item = bill.items.find((i) => i.id === id && !i.removedByAdmin);
    if (!item) skipped.push({ id, reason: "not_found" });
    else if (item.productTypeId) skipped.push({ id, reason: "has_type" });
    else { item.productTypeId = typeId; updated += 1; }
  }
  return { updated, skipped };
};
export const bulkItems = async (action, ids, args = {}) => {
  signedIn();
  await wait();
  if (!BULK_ACTIONS.includes(action)) throw new ApiError("invalid_action");
  if (!Array.isArray(ids) || ids.length === 0) throw new ApiError("no_items");
  if (ids.length > 500) throw new ApiError("too_many_items");
  const targets = bill.items.filter((i) => ids.includes(i.id) && !i.removedByAdmin);
  let skipped = ids.length - targets.length;
  let affected = 0;
  const now = clockNow().toISOString();
  // Like the database (0174): with args.skipBlocked the items the publish gate refuses stay as they are and are reported, the rest go live.
  // Without it the call is all-or-nothing and throws publish_blocked, which the item editor and the single-item Show rely on.
  const skipBlocked = action === "show" && args?.skipBlocked === true;
  const blocked = [];
  if (action === "show") {
    for (const i of targets.filter((t) => !t.visible || t.draft)) {
      if (!gated.has(i.id)) continue;
      const blockers = gateBlockers(i, bill.options.get(i.id)?.axes);
      if (!blockers.length) continue;
      if (!skipBlocked) refusePublish(blockers);
      blocked.push({ id: i.id, blockers });
    }
  }
  const held = new Set(blocked.map((b) => b.id));
  if (action === "hide") targets.forEach((i) => { if (i.visible) { i.visible = false; affected += 1; } });
  else if (action === "show") targets.forEach((i) => { if (!held.has(i.id) && (!i.visible || i.draft)) { i.visible = true; i.draft = false; affected += 1; } });
  else if (action === "delete") {
    const gone = new Set(targets.map((i) => i.id));
    bill.items = bill.items.filter((i) => !gone.has(i.id));
    affected = gone.size;
  } else if (action === "move_section") {
    const section = String(args.section ?? "").trim() || null;
    if (section && section.length > 60) throw new ApiError("invalid_section");
    targets.forEach((i) => { if (i.section !== section) { i.section = section; affected += 1; } });
  } else if (action === "set_availability") {
    if (!["available", "limited_stock", "out_of_stock", "unavailable", "by_appointment"].includes(args.availability)) throw new ApiError("invalid_availability");
    targets.forEach((i) => {
      const relist = ["available", "limited_stock"].includes(args.availability);
      if (i.trackStock && relist && !(i.stockCount > 0)) { skipped += 1; return; }
      if (i.availability === args.availability) return;
      i.availability = args.availability;
      if (i.trackStock && ["out_of_stock", "unavailable"].includes(args.availability)) i.stockCount = 0;
      affected += 1;
    });
  } else if (action === "set_rows") {
    settleFlash();
    const list = args?.rows;
    if (!Array.isArray(list) || list.length === 0 || list.length > 500) throw new ApiError("invalid_rows");
    const failed = [];
    const applied = [];
    const AVAIL = ["available", "limited_stock", "out_of_stock", "unavailable", "by_appointment"];
    for (const r of list) {
      const i = targets.find((t) => t.id === r.id);
      try {
        if (!i) throw new Error("not_found");
        let price = i.price;
        let sale = i.salePrice;
        let avail = i.availability;
        let count = i.stockCount;
        if (Object.prototype.hasOwnProperty.call(r, "price")) {
          if (!["fixed", "from"].includes(i.priceType) || i.price === null) throw new Error("no_fixed_price");
          if ((bill.options.get(i.id)?.axes?.length ?? 0) > 0) throw new Error("has_options");
          if (tiersStore().has(i.id)) throw new Error("has_tiers");
          if (inFlashSale(i.id)) throw new Error("in_flash_sale");
          price = Math.round(Number(r.price) * 100) / 100;
          if (!Number.isFinite(price) || price < 0.01 || price > 9999999999.99) throw new Error("invalid_price");
          if (Object.prototype.hasOwnProperty.call(r, "salePrice")) sale = r.salePrice === null ? null : Number(r.salePrice);
          else if (sale !== null && sale >= price) sale = null;
        }
        if (Object.prototype.hasOwnProperty.call(r, "availability")) {
          if (!AVAIL.includes(r.availability)) throw new Error("invalid_availability");
          if ((bill.options.get(i.id)?.axes?.length ?? 0) > 0) throw new Error("has_options");
          avail = r.availability;
          if (i.trackStock) {
            if (Object.prototype.hasOwnProperty.call(r, "stockCount")) count = r.stockCount;
            else if (["out_of_stock", "unavailable"].includes(avail)) count = 0;
            if (["available", "limited_stock"].includes(avail) && !(count > 0)) throw new Error("needs_count");
          }
        }
        applied.push({ id: i.id, before: { price: i.price, salePrice: i.salePrice, availability: i.availability, stockCount: i.stockCount } });
        if (price !== i.price) i.priceConfirmedAt = now;
        Object.assign(i, { price, salePrice: sale, availability: avail, stockCount: count });
        affected += 1;
      } catch (e) {
        failed.push({ id: r.id, reason: /^[a-z_]+$/.test(e.message) ? e.message : "could_not_save" });
      }
    }
    skipped += failed.length;
    targets.forEach((t) => { t.updatedAt = now; });
    return { affected, skipped, failed, applied };
  } else if (action === "price_percent") {
    settleFlash();
    const eligible = targets.filter((i) => !inFlashSale(i.id));
    const preview = previewPriceChange(eligible, args.percent);
    if (!preview.ok) throw new ApiError("invalid_percent");
    const next = applyPricePreview(eligible, preview);
    skipped += targets.length - eligible.length;
    eligible.forEach((i, n) => { Object.assign(i, { price: next[n].price, priceMax: next[n].priceMax, salePrice: next[n].salePrice, priceConfirmedAt: next[n].price === i.price ? i.priceConfirmedAt : now }); });
    affected = preview.affected;
    skipped += preview.skipped;
    // Variant prices follow the same percent, for the same items (the real bulk change does this in one transaction).
    const tenths = Math.round(Number(args.percent) * 10);
    eligible.forEach((i) => {
      const o = bill.options.get(i.id);
      o?.variants.forEach((v) => {
        if (v.price === null) return;
        const price = scalePrice(v.price, tenths);
        const sale = v.salePrice === null ? null : scalePrice(v.salePrice, tenths);
        Object.assign(v, { price, salePrice: sale === null ? null : sale < price ? sale : price > 1 ? price - 1 : null });
      });
    });
  } else targets.forEach((i) => { i.priceConfirmedAt = now; affected += 1; });
  targets.forEach((i) => { i.updatedAt = now; });
  if (skipBlocked) return { affected, skipped: skipped + blocked.length, blocked };
  return { affected, skipped };
};
export const itemStock = async (id, action, count = null) => {
  signedIn();
  await wait();
  if (!["sold_out", "restock"].includes(action)) throw new ApiError("invalid_action");
  const item = bill.items.find((i) => i.id === id && !i.removedByAdmin);
  if (!item) throw new ApiError("item_not_found");
  if (action === "sold_out") {
    if (item.trackStock) { item.stockCount = 0; item.availability = "out_of_stock"; } else item.availability = "out_of_stock";
  } else if (item.trackStock) {
    if (!Number.isInteger(count) || count < 1 || count > 999999) throw new ApiError("stock_count_required");
    item.stockCount = count;
    item.availability = statusFromCount(count, item.lowStockThreshold);
  } else item.availability = "available";
  item.updatedAt = clockNow().toISOString();
  return { availability: item.availability, stockCount: item.stockCount };
};
export const reorderItems = async (ids) => {
  signedIn();
  await wait();
  if (!Array.isArray(ids) || ids.length === 0) throw new ApiError("no_items");
  let changed = 0;
  ids.forEach((id, n) => {
    const item = bill.items.find((i) => i.id === id);
    if (item && item.sort !== n + 1) { item.sort = n + 1; changed += 1; }
  });
  return changed;
};
export const duplicateItem = async (id) => {
  signedIn();
  await wait();
  const src = bill.items.find((i) => i.id === id && !i.removedByAdmin);
  if (!src) throw new ApiError("item_not_found");
  const now = clockNow().toISOString();
  const copyOf = { ...copy(src), id: `it-copy-${++bill.seq}`, name: `${src.name.slice(0, 111)} (copy)`, visible: false, draft: true, sort: src.sort + 1, imageCount: src.imagePaths.length, imagePaths: src.imagePaths.map((p, n) => `${p}.copy${bill.seq}-${n}`), createdAt: now, updatedAt: now, priceConfirmedAt: now };
  // Like the real thing, the copy has its own files (new paths), in the same order, and the original keeps its own.
  const vids = demoVideos.get(src.id);
  if (vids?.length) demoVideos.set(copyOf.id, vids.map((p, n) => `${p}.copy${bill.seq}-${n}`));
  bill.items.push(copyOf);
  gated.add(copyOf.id);
  // Axes, variants and the size chart come with the copy; picture references do not (the copy gets its own files, re-picked in the editor).
  const o = bill.options.get(src.id);
  if (o) {
    bill.options.set(copyOf.id, copy({
      ...o,
      axes: o.axes.map((a) => ({ ...a, values: a.values.map(({ mediaId, ...v }) => v) })),
      variants: o.variants.map((v) => ({ ...v, id: `${copyOf.id}:${v.key}`, mediaIds: [] }))
    }));
  }
  const g = bill.guides.get(src.id);
  if (g) bill.guides.set(copyOf.id, copy(g));
  const cs = bill.customSizes.get(src.id);
  if (cs) bill.customSizes.set(copyOf.id, copy(cs));
  return copyOf.id;
};
// ---- Performance, History, Deals (demo data; the real numbers come from the rollup tables in Supabase) ----
const METRICS = ["view", "whatsapp", "call", "directions"];
const WEIGHT = { view: 9, whatsapp: 3, call: 2, directions: 1 };
const dayStamp = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
// A fixed pattern per day so charts and totals are stable between renders.
const demoCount = (type, dayIndex, salt) => Math.max(0, Math.round(WEIGHT[type] * (1 + Math.sin(dayIndex / 5 + salt)) * (1 + (dayIndex % 7 === 5 ? 0.6 : 0))));
const rangeStart = (range, today, first) => {
  const months = { "1m": 1, "6m": 6, "12m": 12, "24m": 24, "36m": 36 }[range];
  if (range === "7d") return addDays(today, -6);
  if (range === "all") return first;
  const d = new Date(today);
  d.setUTCMonth(d.getUTCMonth() - months);
  return addDays(d, 1);
};
export const getPerformance = async (range = "1m", itemId = null) => {
  signedIn();
  await wait();
  if (!isPerformanceRange(range)) throw new ApiError("invalid_range");
  if (itemId && !bill.items.some((i) => i.id === itemId)) throw new ApiError("item_not_found");
  const today = new Date(`${dayStamp(clockNow())}T00:00:00Z`);
  const first = addDays(today, -120);
  const from = rangeStart(range, today, first);
  const salt = itemId ? [...itemId].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 7 : 0;
  const span = Math.round((today - from) / 86400000);
  const grain = span <= 62 ? "day" : span <= 400 ? "week" : "month";
  const totals = { view: 0, whatsapp: 0, call: 0, directions: 0 };
  const buckets = new Map();
  for (let d = new Date(from); d <= today; d = addDays(d, 1)) {
    const idx = Math.round((d - first) / 86400000);
    const key = grain === "day" ? dayStamp(d) : grain === "week" ? dayStamp(addDays(d, -((d.getUTCDay() + 6) % 7))) : `${d.toISOString().slice(0, 7)}-01`;
    const b = buckets.get(key) ?? { bucket: key, view: 0, whatsapp: 0, call: 0, directions: 0 };
    for (const m of METRICS) {
      const n = idx < 0 ? 0 : Math.round(demoCount(m, idx, salt) / (itemId ? 3 : 1));
      b[m] += n;
      totals[m] += n;
    }
    buckets.set(key, b);
  }
  return normalizePerformance({ range, grain, from: dayStamp(from), to: dayStamp(today), totals, series: [...buckets.values()] });
};
const demoHistory = (item) => {
  const fields = [["price", "450", "500"], ["name", "Fade", item.name], ["availability", "available", "limited_stock"], ["price", "500", "550"], ["description", "", "Fresh and clean."], ["price", "550", "600"], ["section", "", item.section ?? "General"], ["visible", "false", "true"]];
  const base = new Date(item.updatedAt ?? clockNow()).getTime();
  return fields.map(([field, oldValue, newValue], n) => ({ id: n + 1, field, old_value: oldValue, new_value: newValue, actor_role: "seller", created_at: new Date(base - n * 86400000 * 3).toISOString() }));
};
export const getItemHistory = async (itemId) => {
  signedIn();
  await wait();
  const item = bill.items.find((i) => i.id === itemId);
  if (!item) throw new ApiError("item_not_found");
  const limit = limitsFor(bill.business.planKey, null).historyEntries;
  const all = demoHistory(item);
  const entries = limit == null ? all : all.slice(0, limit);
  return { limit, total: all.length, locked: limit != null && all.length > limit, entries };
};
export const getItemDeals = async (itemId) => {
  signedIn();
  await wait();
  if (!bill.items.some((i) => i.id === itemId)) throw new ApiError("item_not_found");
  if (!limitsFor(bill.business.planKey, null).flashAttribution) return { locked: true, flash: [], offers: [] };
  const flash = bill.flash.filter((f) => f.itemId === itemId || f.item_id === itemId).map((f, n) => ({ id: f.id, headline: f.headline ?? null, status: f.status, starts_at: f.startsAt ?? f.starts_at, ends_at: f.endsAt ?? f.ends_at, view: 12 + n, whatsapp: 4, call: 2, directions: 1 }));
  return { locked: false, flash, offers: [] };
};
export const importItems = async (rows) => {
  signedIn();
  await wait();
  if (bill.business.planKey !== "premium") throw new ApiError("premium_required");
  if (!Array.isArray(rows) || rows.length === 0) throw new ApiError("no_rows");
  if (rows.length > 500) throw new ApiError("too_many_rows");
  const formula = (v) => /^[=+\-@]/.test(String(v ?? ""));
  // Like seller_import_items: a bad name, section or unit refuses the whole import, but a row whose optional details are not valid
  // is skipped and reported, and the other rows are still created.
  if (rows.some((r) => [r.name, r.section, r.unit].some(formula))) throw new ApiError("formula_rejected");
  const arr = (v) => (Array.isArray(v) ? v : []);
  const detailFormula = (r) =>
    [r.brand, r.short_description, r.pack_size, r.terms, ...arr(r.includes).map((e) => (typeof e === "string" ? e.trim() : e)), ...arr(r.highlights).flatMap((h) => [h?.text, h?.title]), ...arr(r.specs).flatMap((x) => [x?.label, x?.value])].some(formula);
  const detailsOf = (r) => {
    if (detailFormula(r)) return { error: "formula_rejected" };
    const listOk = (v) => v === undefined || v === null || Array.isArray(v);
    if (!listOk(r.includes) || !listOk(r.highlights) || !listOk(r.specs)) return { error: "invalid_details" };
    if (arr(r.includes).some((e) => typeof e !== "string")) return { error: "invalid_details" };
    const sentKeys = { brand: r.brand, shortDescription: r.short_description, packSize: r.pack_size, terms: r.terms };
    const f = Object.fromEntries(Object.entries(sentKeys).filter(([, v]) => v !== undefined && v !== null));
    f.includes = arr(r.includes).map((e) => e.trim()).filter(Boolean);
    f.highlights = arr(r.highlights);
    f.specs = arr(r.specs);
    const out = storedItemDetails(f);
    return out.ok ? { value: out.value } : { error: "invalid_details" };
  };
  const checked = rows.map((r, n) => ({ r, row: Number.isInteger(r.row) && r.row >= 0 ? r.row : n + 1, ...detailsOf(r) }));
  const skipped = checked.filter((c) => c.error).map((c) => ({ row: c.row, error: c.error }));
  const now = clockNow().toISOString();
  let sort = Math.max(0, ...bill.items.map((i) => i.sort));
  const made = checked.filter((c) => !c.error).map(({ r, value }) => ({
    brand: null, shortDescription: null, packSize: null, terms: null, includes: [], highlights: [], specs: [], ...value,
    id: `it-imp-${++bill.seq}`, name: r.name, price: r.price ?? null, priceMax: r.price_max ?? null, priceType: r.price_type, unit: r.unit ?? null, salePrice: null,
    availability: r.availability ?? "available", visible: false, draft: true, hiddenByAdmin: false, removedByAdmin: false, adminHideReason: null, description: "",
    section: r.section ?? null, stockCount: null, trackStock: false, lowStockThreshold: 3, showStockCount: false, availableFrom: null, season: null, sort: (sort += 1),
    tags: r.tags ?? [], badge: null, variants: [], priceConfirmedAt: now, createdAt: now, updatedAt: now, imageCount: 0, imagePaths: [], hasVideo: false,
    productTypeId: typeof r.product_type_id === "string" && r.product_type_id ? r.product_type_id : null,
  }));
  bill.items.push(...made);
  made.forEach((m) => gated.add(m.id));
  return { created: made.length, skipped };
};
export const getSavedViews = async () => { signedIn(); await wait(); return copy(bill.views); };
export const saveSavedViews = async (views) => {
  signedIn();
  await wait();
  const check = validateSavedViews(views);
  if (!check.ok) throw new ApiError(views?.length > MAX_SAVED_VIEWS ? "too_many_views" : "invalid_view", check.message);
  bill.views = copy(views);
  return copy(bill.views);
};
export const listFlashSales = async () => { signedIn(); await wait(); settleFlash(); return bill.flash.map(flashView).sort((a, b) => (a.startsAt < b.startsAt ? 1 : -1)); };
export const getFlashQuota = async () => {
  signedIn();
  await wait();
  settleFlash();
  return flashQuota(bill.flash, FLASH_LIMITS[bill.business.planKey], nowMs());
};
export const createFlashSale = async (input) => {
  writer();
  await wait();
  settleFlash();
  const item = bill.items.find((i) => i.id === input.itemId);
  flashCheckItem(item);
  const v = validateFlashSale({ ...input, itemPrice: item.price }, nowMs());
  if (!v.ok) throw new ApiError(v.error);
  // Per option (migration 0095): a sale on chosen combinations needs an item with options, and every target must be a sold combination.
  const opts = bill.options.get(item.id);
  if (input.variantTarget === "chosen" || (input.variantOverrides ?? []).length > 0) {
    if (!opts?.axes?.length) throw new ApiError("flash_needs_combinations");
    const table = flashOptionTable({ axes: opts.axes, variants: opts.variants }, { discountType: input.discountType, discountValue: input.discountValue, variantTarget: input.variantTarget, variantOverrides: input.variantOverrides });
    if (!table.ok) throw new ApiError(table.error);
  }
  const { startsAt, endsAt } = v.value;
  const open = bill.flash.filter((s) => ["scheduled", "live"].includes(s.status));
  if (open.some((s) => s.itemId === item.id && s.startsAt < endsAt && startsAt < s.endsAt)) throw new ApiError("item_has_sale");
  const limits = FLASH_LIMITS[bill.business.planKey];
  if (open.filter((s) => s.startsAt < endsAt && startsAt < s.endsAt).length >= limits.flashSalesConcurrent) throw new ApiError("limit_reached", "limit_reached:flash_concurrent");
  if (flashQuota([...bill.flash, { status: "scheduled", startsAt, endsAt }], limits, nowMs()).monthlyUsed > limits.flashSalesPerMonth) throw new ApiError("limit_reached", "limit_reached:flash_per_month");
  const sale = {
    id: `fs-${++bill.seq}`, itemId: item.id, itemName: item.name, headline: v.value.headline, startsAt, endsAt, discountType: v.value.discountType, discountValue: v.value.discountValue,
    variantTarget: input.variantTarget === "chosen" ? "chosen" : "all", variantOverrides: input.variantTarget === "chosen" ? copy(input.variantOverrides ?? []) : [],
    quantityNote: v.value.quantityNote, afterEnd: v.value.afterEnd, status: Date.parse(startsAt) <= nowMs() ? "live" : "scheduled", endedAt: null, endedReason: null, createdAt: clockNow().toISOString(),
  };
  bill.flash.push(sale);
  emit("flash_sales", "INSERT", sale);
  return flashView(sale);
};
export const updateFlashSale = async (id, { headline, quantityNote }) => {
  writer();
  await wait();
  settleFlash();
  const sale = bill.flash.find((s) => s.id === id);
  if (!sale) throw new ApiError("not_found");
  if (!["scheduled", "live"].includes(sale.status)) throw new ApiError("flash_closed");
  const v = validateFlashSale({ itemPrice: 1000, discountType: "percent", discountValue: 10, endsAt: new Date(nowMs() + 60000).toISOString(), afterEnd: "keep", headline, quantityNote }, nowMs());
  if (!v.ok) throw new ApiError(v.error);
  Object.assign(sale, { headline: v.value.headline, quantityNote: v.value.quantityNote });
  emit("flash_sales", "UPDATE", sale);
  return flashView(sale);
};
export const extendFlashSale = async (id, endsAt) => {
  writer();
  await wait();
  settleFlash();
  const sale = bill.flash.find((s) => s.id === id);
  if (!sale) throw new ApiError("not_found");
  if (!["scheduled", "live"].includes(sale.status) || Date.parse(sale.endsAt) <= nowMs()) throw new ApiError("flash_closed");
  const end = Date.parse(endsAt);
  if (!Number.isFinite(end) || end <= Date.parse(sale.endsAt)) throw new ApiError("invalid_window");
  if (end - Date.parse(sale.startsAt) > FLASH_MAX_MS) throw new ApiError("duration_too_long");
  sale.endsAt = new Date(end).toISOString();
  emit("flash_sales", "UPDATE", sale);
  return true;
};
export const endFlashSale = async (id) => {
  writer();
  await wait();
  settleFlash();
  const sale = bill.flash.find((s) => s.id === id);
  if (!sale) throw new ApiError("not_found");
  if (!["scheduled", "live"].includes(sale.status)) throw new ApiError("flash_closed");
  closeFlash(sale, "seller");
  return true;
};

const OFFER_LIMITS = { standard: { activeOffers: 8 }, premium: { activeOffers: null } };
export const listOffers = async () => { signedIn(); await wait(); return copy(bill.offers).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)); };
export const getOfferQuota = async () => { signedIn(); await wait(); return offerQuota(bill.offers, OFFER_LIMITS[bill.business.planKey], nowMs()); };
export const saveOffer = async (id, f) => {
  writer();
  await wait();
  const old = id ? bill.offers.find((o) => o.id === id) : null;
  if (id && !old) throw new ApiError("offer_not_found");
  const v = validateOffer(f, { items: bill.items.filter((i) => !i.hiddenByAdmin && !i.removedByAdmin), nowMs: nowMs(), existing: old });
  if (!v.ok) throw new ApiError(v.error, v.field);
  const others = bill.offers.filter((o) => o.id !== id);
  const wouldRun = offerPhase({ ...v.value, active: true }, nowMs()) !== "ended";
  if (wouldRun && !offerQuota(others, OFFER_LIMITS[bill.business.planKey], nowMs()).canCreate) throw new ApiError("limit_reached", "limit_reached:offers");
  const at = clockNow().toISOString();
  const row = { ...(old ?? { id: `of-${++bill.seq}`, active: true, status: "active", createdAt: at }), ...v.value, updatedAt: at };
  if (!old) bill.offers.push(row);
  else Object.assign(old, row);
  return copy(row);
};
export const setOfferActive = async (id, active) => {
  writer();
  await wait();
  const o = bill.offers.find((x) => x.id === id);
  if (!o) throw new ApiError("offer_not_found");
  o.active = !!active;
  o.status = active ? "active" : "paused";
  return true;
};
export const endOffer = async (id) => {
  writer();
  await wait();
  const o = bill.offers.find((x) => x.id === id);
  if (!o) throw new ApiError("offer_not_found");
  if (o.startsAt && Date.parse(o.startsAt) > nowMs()) { bill.offers = bill.offers.filter((x) => x.id !== id); return "removed"; }
  o.endsAt = clockNow().toISOString();
  o.status = "ended";
  return "ended";
};

export const deleteOffer = async (id) => {
  writer();
  await wait();
  if (!bill.offers.some((x) => x.id === id)) throw new ApiError("offer_not_found");
  bill.offers = bill.offers.filter((x) => x.id !== id);
  return true;
};

const todayNairobi = () => nairobiNow(clockNow(), safeShopZone(bill.business.timezone)).date;
const pruneExceptions = () => { bill.exceptions = bill.exceptions.filter((e) => lastDayOf(e) >= todayNairobi()).sort((a, b) => (a.date < b.date ? -1 : 1)); };
export const listExceptions = async () => { signedIn(); await wait(); pruneExceptions(); return copy(bill.exceptions); };
export const saveException = async ({ id = null, date, kind, intervals = [], note = null, until = null, weekdays = null }) => {
  writer();
  await wait();
  const v = validateException({ date, kind, intervals, note, until, weekdays }, todayNairobi());
  if (!v.ok) throw new ApiError(v.error);
  pruneExceptions();
  const key = id ?? `x${++bill.seq + 500}`;
  const known = bill.exceptions.some((e) => e.id === key);
  if (kind !== "break" && bill.exceptions.some((e) => e.date === date && e.kind !== "break" && e.id !== key)) throw new ApiError("date_taken");
  if (!known && bill.exceptions.length >= EXCEPTION_LIMIT) throw new ApiError("limit_reached", "limit_reached:exceptions");
  bill.exceptions = [...bill.exceptions.filter((e) => e.id !== key), { id: key, ...v.value }].sort((a, b) => (a.date < b.date ? -1 : 1));
  emit("businesses", "UPDATE", bill.business);
  return copy(bill.exceptions.find((e) => e.id === key));
};
export const deleteException = async (id) => {
  writer();
  await wait();
  const found = bill.exceptions.some((e) => e.id === id);
  bill.exceptions = bill.exceptions.filter((e) => e.id !== id);
  emit("businesses", "UPDATE", bill.business);
  return found;
};

export const subscribe = (tables, onEvent) => {
  const entry = { tables: tables?.length ? tables : ["payments", "businesses", "messages", "message_attachments", "flags", "flag_attachments", "flash_sales"], fn: onEvent };
  bill.listeners.add(entry);
  return () => bill.listeners.delete(entry);
};


// ---------------------------------------------------------------------------
// Gallery, team and class timetable (same rules as the database)
// ---------------------------------------------------------------------------
const MOCK_LIMITS = { standard: { galleryPhotos: 5 }, premium: { galleryPhotos: 20 } };
const writable = () => { signedIn(); if (bill.business.status === "suspended") throw new ApiError("account_suspended"); };
const photoUrl = (file) => (typeof URL.createObjectURL === "function" && file instanceof Blob ? URL.createObjectURL(file) : `mock/gallery-${++bill.seq}.webp`);
const countedGallery = () => bill.gallery.filter((g) => !g.deleted && g.adminState === "ok");
export const listGallery = async () => { signedIn(); await wait(); return copy(bill.gallery.filter((g) => !g.deleted).sort((a, b) => a.sort - b.sort)); };
export const addGalleryPhoto = async ({ file, caption, pairId, pairRole }) => {
  writable();
  await wait();
  if (!["image/jpeg", "image/png", "image/webp"].includes(file?.type)) throw new ApiError("unsupported_type");
  if (countedGallery().length >= limitsFor(bill.business.planKey, MOCK_LIMITS).galleryPhotos) throw new ApiError("limit_reached", "limit_reached:gallery_photos");
  if (pairId && !PAIR_CATEGORIES.includes(bill.business.categoryId)) throw new ApiError("pair_category");
  const id = `gal${++bill.seq}`;
  const path = photoUrl(file);
  bill.gallery.push({ id, path, caption: String(caption ?? "").trim().slice(0, GALLERY_CAPTION_MAX) || null, pairId: pairId ?? null, pairRole: pairRole ?? null, sort: Math.max(-1, ...bill.gallery.map((g) => g.sort)) + 1, width: 800, height: 600, adminState: "ok", adminReason: null, deleted: false });
  return { id, path };
};
export const updateGalleryCaption = async (ids, caption) => {
  writable();
  await wait();
  for (const g of bill.gallery) if (ids.includes(g.id)) g.caption = String(caption ?? "").trim().slice(0, GALLERY_CAPTION_MAX) || null;
};
export const deleteGalleryPhotos = async (ids) => { writable(); await wait(); for (const g of bill.gallery) if (ids.includes(g.id)) g.deleted = true; };
export const restoreGalleryPhotos = async (ids) => {
  writable();
  await wait();
  const back = bill.gallery.filter((g) => ids.includes(g.id) && g.deleted && g.adminState === "ok");
  if (countedGallery().length + back.length > limitsFor(bill.business.planKey, MOCK_LIMITS).galleryPhotos) throw new ApiError("limit_reached", "limit_reached:gallery_photos");
  for (const g of back) g.deleted = false;
};
export const purgeGalleryPhotos = async (ids) => { writable(); await wait(); bill.gallery = bill.gallery.filter((g) => !(ids.includes(g.id) && g.deleted)); };
export const reorderGallery = async (ids) => {
  writable();
  await wait();
  if (new Set(ids).size !== ids.length) throw new ApiError("invalid_order");
  ids.forEach((id, i) => { const g = bill.gallery.find((x) => x.id === id && !x.deleted); if (g) g.sort = i; });
  return ids.length;
};

export const listStaff = async () => { signedIn(); await wait(); return copy(bill.staff); };
export const uploadStaffPhoto = async (file) => {
  writable();
  await wait();
  if (!["image/jpeg", "image/png", "image/webp"].includes(file?.type)) throw new ApiError("unsupported_type");
  return { path: photoUrl(file) };
};
export const saveStaff = async (id, draft) => {
  writable();
  await wait();
  if (Object.keys(validateStaffDraft(draft)).length) throw new ApiError("invalid_staff");
  const serviceIds = draft.serviceIds ?? [];
  if (serviceIds.length) {
    if (bill.business.planKey !== "premium") throw new ApiError("premium_only", "premium_only:services");
    if (serviceIds.some((s) => !bill.items.some((i) => i.id === s))) throw new ApiError("item_not_owned");
  }
  const fields = { name: draft.name.trim(), role: draft.role?.trim() || null, specialties: draft.specialties ?? [], photoPath: draft.photoPath ?? null, socials: normalizeSocials(draft.socials).value, serviceIds };
  const found = id ? bill.staff.find((m) => m.id === id) : null;
  if (id && !found) throw new ApiError("not_found");
  if (found) Object.assign(found, fields);
  else bill.staff.push({ id: `stf${++bill.seq}`, sort: bill.staff.length, adminState: "ok", adminReason: null, socials: {}, ...fields });
  return { id: found?.id ?? bill.staff.at(-1).id };
};
export const deleteStaff = async (id) => {
  writable();
  await wait();
  bill.staff = bill.staff.filter((m) => m.id !== id);
  for (const s of bill.slots) if (s.staffId === id) s.staffId = null;
};

export const listTimetable = async () => { signedIn(); await wait(); return copy([...bill.slots].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))); };
export const saveSlot = async (id, draft) => {
  writable();
  await wait();
  const premium = bill.business.planKey === "premium";
  if (!id && !premium) throw new ApiError("premium_only", "premium_only:timetable");
  if (!TIMETABLE_CATEGORIES.includes(bill.business.categoryId)) throw new ApiError("timetable_category");
  const slots = bill.slots.map((s) => ({ id: s.id, day_of_week: s.dayOfWeek, start_time: s.startTime, end_time: s.endTime, staff_id: s.staffId }));
  const errors = validateSlotDraft({ id, day_of_week: Number(draft.dayOfWeek), start_time: draft.startTime, end_time: draft.endTime, class_name: draft.className, staff_id: draft.staffId || null }, slots, bill.staff);
  if (errors.staff_id?.includes("already has a class")) throw new ApiError("trainer_busy");
  if (Object.keys(errors).length) throw new ApiError("invalid_slot");
  const fields = { dayOfWeek: Number(draft.dayOfWeek), startTime: draft.startTime, endTime: draft.endTime, className: draft.className.trim(), staffId: draft.staffId || null };
  const found = id ? bill.slots.find((s) => s.id === id) : null;
  if (found) { Object.assign(found, fields); return copy(found); }
  const made = { id: `slt${++bill.seq}`, adminState: "ok", adminReason: null, ...fields };
  bill.slots.push(made);
  return copy(made);
};
export const deleteSlot = async (id) => { writable(); await wait(); bill.slots = bill.slots.filter((s) => s.id !== id); };

// Test and demo hooks: what the admin or the automatic matcher does on the server.
export const __mock = {
  state: bill,
  emit,
  setClock: (iso) => { bill.now = iso; },
  setSignals: (rows) => { bill.signals = rows; },
  setItems: (rows) => { bill.items = rows; },
  setPaybill: (v) => { bill.paybill = v; emit("businesses"); },
  setBusiness: (patch) => { Object.assign(bill.business, patch); emit("businesses", "UPDATE", bill.business); },
  setPaidInDays: (days) => { bill.business.paidUntil = ISO(clockNow().getTime() + days * DAY); emit("businesses", "UPDATE", bill.business); },
  post,
  /** What staff do: send a message (optionally asking for a reply), or open a seller's reply. */
  adminSend({ parentId = null, subject = "Message from EpicMKT", body, needsReply = false, files = [] }) {
    const id = `msg${++bill.seq}`;
    const parent = parentId ? bill.messages.find((m) => m.id === parentId) : null;
    const m = {
      id, kind: "general", subject: parent ? `Re: ${String(parent.subject).replace(/^(Re: )+/, "")}` : subject, body, data: {}, readAt: null, createdAt: clockNow().toISOString(),
      sender: "admin", threadId: parent ? parent.threadId ?? parent.id : id, parentId, needsReply, deliveredAt: null, adminDeliveredAt: null, adminReadAt: null, attachments: files,
    };
    bill.messages.unshift(m);
    emit("messages", "INSERT", m);
    return m;
  },
  adminRead(id) {
    const m = bill.messages.find((x) => x.id === id);
    if (m) { m.adminDeliveredAt ??= clockNow().toISOString(); m.adminReadAt = clockNow().toISOString(); emit("messages", "UPDATE", m); }
    return m;
  },
  confirmPayment(id, via = "admin") {
    const p = bill.payments.find((x) => x.id === id);
    if (!p || p.status === "confirmed") return p;
    const today = nairobiDay(clockNow());
    const paid = bill.business.paidUntil ? nairobiDay(bill.business.paidUntil) : null;
    const next = (d) => addCalendarMonth(d).toISOString().slice(0, 10);
    const day = (s) => new Date(`${s}T00:00:00+03:00`).toISOString();
    if (p.kind === "first" || p.kind === "renewal") {
      const start = paid && today <= new Date(new Date(`${paid}T00:00:00Z`).getTime() + DAY).toISOString().slice(0, 10) ? paid : today;
      const end = next(start);
      Object.assign(p, { periodStart: start, periodEnd: end });
      bill.business.paidUntil = day(end);
      if (["pending", "expired"].includes(bill.business.status)) bill.business.status = "live";
    } else if (p.kind === "upgrade") {
      bill.business.planKey = p.planKey;
      Object.assign(p, { periodStart: today, periodEnd: paid });
    }
    p.status = "confirmed";
    p.months = p.months ?? 1;
    p.confirmedVia = via;
    p.confirmedAt = clockNow().toISOString();
    p.receiptNo = `EPM-R-2026-${String(900 + ++bill.seq).padStart(6, "0")}`;
    emit("payments", "UPDATE", p);
    emit("businesses", "UPDATE", bill.business);
    post("payment", "Payment received", `We received KES ${p.amount}. Receipt ${p.receiptNo}.`, { payment_id: p.id }, `payment:${p.id}`);
    return p;
  },
  // What the server does when Safaricom reports a payment for this seller: the money is credited, whole months are
  // taken from the credit and the listing is extended; anything left stays as credit. 0 just re-checks the credit.
  autoPay(amount) {
    const price = priceOf(bill.business.categoryId, bill.business.planKey);
    bill.business.creditKes = (bill.business.creditKes ?? 0) + amount;
    // Renewing on the other plan (as migration 0139): switch first if the money covers the switch and a month, else hold it.
    if (bill.intent?.purpose === "plan_switch") {
      const target = bill.intent.targetPlan;
      let q = null;
      try { q = instructionsFor({ purpose: "renewal", targetPlan: target }); } catch { q = null; }
      if (q && q.planKey !== bill.business.planKey) {
        const due = q.quote?.switchDue ?? 0;
        const back = q.quote?.switchCredit ?? 0;
        if (bill.business.creditKes + back >= q.amount + due) {
          bill.intent = null;
          if (due > 0) {
            spendCredit({ ...q, purpose: "upgrade", amount: due, planKey: target });
          } else {
            bill.business.planKey = target;
            bill.business.creditKes += back;
            post("payment", "Plan changed", `You are now on ${target === "premium" ? "Premium" : "Standard"} at KES ${q.amount} a month.${back > 0 ? ` KES ${back} for the unused days is kept as credit toward your renewal.` : ""}`, {}, null);
          }
          return __mock.autoPay(0);
        }
        post("payment", "Payment received, balance due", `We received KES ${amount} toward renewing on ${target}. KES ${q.amount + due - back - bill.business.creditKes} more is needed.`, {}, null);
        emit("businesses", "UPDATE", bill.business);
        return { outcome: "held", credit: bill.business.creditKes };
      }
      bill.intent = null;
    }
    if (bill.intent) {
      // Money for an upgrade or category change is held for it, never taken as a renewal month.
      let q = null;
      try { q = instructionsFor(bill.intent); } catch { bill.intent = null; }
      if (q && q.amount > 0) {
        if (bill.business.creditKes >= q.amount) {
          const changeId = bill.intent.changeId;
          bill.intent = null;
          const out = spendCredit(q, changeId);
          emit("businesses", "UPDATE", bill.business);
          if (bill.business.creditKes < price) return out;
        } else {
          post("payment", "Payment received, balance due", `We received KES ${amount}. KES ${q.amount - bill.business.creditKes} more is needed.`, {}, null);
          emit("businesses", "UPDATE", bill.business);
          return { outcome: "held", credit: bill.business.creditKes };
        }
      }
    }
    // Same rule as the server: carry on from the old date if paid by the end of the grace day, never more than 12 months ahead.
    const plan = renewalNow();
    const months = Math.min(Math.floor(bill.business.creditKes / price), plan.allowed);
    const day = (d) => new Date(`${d}T00:00:00+03:00`).toISOString();
    if (months >= 1) {
      const start = plan.start;
      const end = plan.until(months);
      bill.business.paidUntil = day(end);
      if (["pending", "expired"].includes(bill.business.status)) bill.business.status = "live";
      bill.business.creditKes -= months * price;
      const row = {
        id: `pay-${++bill.seq + 1}`, businessId: bill.business.id, amount: months * price, kind: "renewal", status: "confirmed", mpesaCode: `AUTO${String(bill.seq).padStart(6, "0")}`,
        planKey: bill.business.planKey, categoryId: bill.business.categoryId, accountRef: bill.business.sellerId, confirmedVia: "auto", declineReason: null,
        receiptNo: `EPM-R-2026-${String(900 + ++bill.seq).padStart(6, "0")}`, periodStart: start, periodEnd: end, months, submittedAt: clockNow().toISOString(),
        confirmedAt: clockNow().toISOString(), createdAt: clockNow().toISOString(), changeId: null,
      };
      bill.payments.unshift(row);
      emit("payments", "INSERT", row);
      post("payment", "Payment received", `We received your payment. ${months} month${months === 1 ? "" : "s"} added. Receipt ${row.receiptNo}.`, { payment_id: row.id }, `payment:${row.id}`);
    } else {
      post("payment", "Payment received, balance due", `We received KES ${amount}. One month costs KES ${price}.`, {}, null);
    }
    emit("businesses", "UPDATE", bill.business);
    return { outcome: months >= 1 ? "applied" : "part_paid", months, credit: bill.business.creditKes };
  },
  rejectPayment(id, reason = null) {
    const p = bill.payments.find((x) => x.id === id);
    p.status = "rejected";
    p.declineReason = reason;
    bill.usedCodes.delete(p.mpesaCode);
    emit("payments", "UPDATE", p);
  },
};

// ---- Open values dictionary (A18, mirrors migration 0090) ----
const valueJson = (v) => ({ id: v.id, kind: v.kind, label: v.label, key: v.key, status: v.status, hex: v.hex ?? null, tags: v.tags ?? [] });
const liveValue = (kind, key) => {
  const v = bill.values.find((x) => x.kind === kind && x.key === key && x.status !== "merged");
  if (v) return v;
  const old = bill.values.find((x) => x.kind === kind && x.key === key && x.status === "merged");
  return old ? bill.values.find((x) => x.id === old.mergedInto) ?? null : null;
};
const valueUses = (id) => [...bill.valueLinks.values()].filter((l) => l.some((u) => u.valueId === id)).length;
export const findOptionValues = async (kind, query = "", limit = 8) => {
  signedIn();
  await wait();
  const probe = validateOpenValue({ kind, label: "x" });
  if (!probe.ok) throw new ApiError("invalid_kind");
  const label = String(query ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  const key = normalizeValueKey(label);
  const pool = bill.values.map((v) => ({ ...v, use_count: valueUses(v.id) }));
  const exact = key ? liveValue(kind, key) : null;
  let matches = key ? matchOpenValues(pool, kind, label, { limit }) : matchOpenValuesAll(pool, kind, limit);
  if (exact && !matches.some((m) => m.id === exact.id)) matches = [{ ...exact, use_count: valueUses(exact.id) }, ...matches];
  const canAdd = key !== "" && label.length <= 60 && !exact;
  return { kind, query: label, matches: matches.map((v) => ({ ...valueJson(v), uses: v.use_count ?? valueUses(v.id) })), canAdd, addLabel: canAdd ? label : null };
};
const matchOpenValuesAll = (pool, kind, limit) => pool.filter((v) => v.kind === kind && v.status !== "merged")
  .sort((a, b) => (b.status === "approved") - (a.status === "approved") || b.use_count - a.use_count || a.label.localeCompare(b.label)).slice(0, limit);
export const addOptionValue = async (kind, label, hex = null) => {
  signedIn();
  await wait();
  const r = validateOpenValue({ kind, label, hex });
  if (!r.ok) throw new ApiError(r.error.code);
  const found = liveValue(kind, r.value.key);
  if (found) return { created: false, value: valueJson(found) };
  if (bill.values.filter((v) => v.status === "pending").length >= 50) throw new ApiError("too_many_pending");
  const made = { id: `ov-${++bill.seq}`, kind, key: r.value.key, label: r.value.label, status: "pending", hex: r.value.hex, tags: [], mergedInto: null };
  bill.values.push(made);
  return { created: true, value: valueJson(made) };
};
export const linkItemValues = async (itemId, uses) => {
  signedIn();
  await wait();
  if (!bill.items.some((i) => i.id === itemId && !i.removedByAdmin)) throw new ApiError("item_not_found");
  if (!Array.isArray(uses) || uses.length > 120) throw new ApiError("invalid_uses");
  const out = [];
  for (const u of uses) {
    const v = bill.values.find((x) => x.id === u?.valueId);
    if (!["brand", "spec", "axis"].includes(u?.slot)) throw new ApiError("invalid_uses");
    if (!v) throw new ApiError("value_not_found");
    out.push({ slot: u.slot, valueId: v.status === "merged" ? v.mergedInto : v.id });
  }
  if (out.length) bill.valueLinks.set(itemId, out); else bill.valueLinks.delete(itemId);
  return out.length;
};
