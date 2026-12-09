// The ONE place that knows what currency this visitor is looking at.
//
// Display state is global on purpose: a visitor has one preferred currency, and every price on every page follows it. The state
// is a plain module object (not React), so the shared UI package and plain functions can read it. The client store owns changing
// it and re-renders the page when it changes.
//
// Each price has its own SOURCE currency (the shop's). formatMoney(amount, sourceCurrency) is therefore:
//   - same currency as the display one -> the exact seller price, "KES 1,500";
//   - different currency, and a usable rate -> an estimate, "≈ USD 11.60";
//   - different currency, no usable rate  -> the exact seller price in the seller's currency. Never a wrong number.

import { DEFAULT_CURRENCY, currencyOf, currencyForCountry, labelOf } from "./currencies.js";
import { canConvert } from "./rates.js";
import { estimate } from "./estimate.js";
import { amountDigits, formatStored } from "./format.js";

let state = { currency: DEFAULT_CURRENCY, rates: null, now: () => Date.now() };

export const getMoneyDisplay = () => state;

// The currency of the shop being worked on, for the SELLER's screens (the buyer's site never sets it and stays on the default). A seller
// edits one shop at a time and everything they type and read is in that shop's currency: see entry.js. Set once, when the shop loads.
let shop = DEFAULT_CURRENCY;
export const getShopCurrency = () => shop;
export const setShopCurrency = (code) => {
  shop = currencyOf(code);
  return shop;
};

/** The shop's own price in its own currency, never converted: what a seller sees. Same as formatNative with the shop's currency. */
export const formatShop = (stored, { empty = formatStored(0, shop), ...opts } = {}) => formatStored(stored, shop, { empty, ...opts });

export function setMoneyDisplay(next = {}) {
  state = {
    currency: "currency" in next ? currencyOf(next.currency) : state.currency,
    rates: "rates" in next ? next.rates : state.rates,
    now: typeof next.now === "function" ? next.now : state.now
  };
  return state;
}

/** Test helper / reset. */
export const resetMoneyDisplay = () => setMoneyDisplay({ currency: DEFAULT_CURRENCY, rates: null, now: () => Date.now() });

/** Will a price in `source` be shown as an estimate in the current display currency? */
export function isConverted(source) {
  const from = currencyOf(source);
  return from !== state.currency && canConvert(state.rates, from, state.currency, state.now());
}

/** The shown amount: { text, converted, stored, currency, original } where `original` is the seller's own price text. */
export function priceView(stored, source = DEFAULT_CURRENCY, opts = {}) {
  const from = currencyOf(source);
  const original = formatStored(stored, from, opts);
  if (stored === null || stored === undefined || stored === "") return { text: original, converted: false, stored: null, currency: from, original };
  if (!Number.isFinite(Number(stored))) return { text: original, converted: false, stored: null, currency: from, original };
  if (!isConverted(from)) return { text: original, converted: false, stored: Number(stored), currency: from, original };
  const est = estimate(Number(stored), from, state.currency, state.rates);
  if (!est) return { text: original, converted: false, stored: Number(stored), currency: from, original };
  // An estimate that lands on a whole dollar is written without cents ("≈ USD 12"); otherwise the currency's usual decimals.
  const decimals = Number.isInteger(est.major) ? 0 : opts.decimals;
  return { text: `≈ ${formatStored(est.stored, state.currency, { ...opts, decimals })}`, converted: true, stored: est.stored, currency: state.currency, original };
}

/**
 * A total over lines that may be in different currencies (the Saved drawer holds shops from more than one country): every part is shown
 * in the visitor's currency, as an estimate (≈) where it had to be converted. `parts` is [{ stored, currency }].
 * -> { text, converted, complete }. A part that cannot be converted (no usable rate) is never added to the others as if the numbers matched:
 * it is written out in its own currency after a "+", and `complete` is false.
 */
export function sumView(parts) {
  const shown = (Array.isArray(parts) ? parts : []).filter((p) => Number.isFinite(Number(p?.stored)));
  let mine = 0;
  let converted = false;
  const own = new Map();
  for (const p of shown) {
    const v = priceView(Number(p.stored), p.currency);
    if (v.currency === state.currency) {
      mine += v.stored;
      converted = converted || v.converted;
    } else {
      own.set(v.currency, (own.get(v.currency) ?? 0) + Number(p.stored));
    }
  }
  const pieces = [];
  if (mine > 0 || own.size === 0) pieces.push(`${converted ? "≈ " : ""}${formatStored(mine, state.currency)}`);
  for (const [code, sum] of own) pieces.push(formatStored(sum, code));
  return { text: pieces.join(" + "), converted, complete: own.size === 0 };
}

/** The shown price as text. */
export const formatMoney = (stored, source = DEFAULT_CURRENCY, opts) => priceView(stored, source, opts).text;

/** The number only ("11.60", "6,500"), for a price shown next to its own currency label ("$", "KES"). */
export function moneyDigits(stored, source = DEFAULT_CURRENCY, opts) {
  const view = priceView(stored, source, opts);
  // `label` is what stands in front of the number ("$", "KES"); `currency` is the code, for anything that needs to know which one it is.
  return { digits: view.text.replace(/^≈\s?/, "").replace(/^[A-Z]{3}\s?/, "").replace(/^\$/, ""), currency: view.currency, label: labelOf(view.currency), converted: view.converted };
}

/** The seller's own price, never converted: for what is sent to the seller (the order message) and what the seller sees. */
// Written with the CODE ("USD 49.99"), never the symbol: this is what goes into a message to a seller, where a price must not be ambiguous.
export const formatNative = (stored, source = DEFAULT_CURRENCY, opts) => formatStored(stored, source, { symbol: false, ...opts });

/**
 * Which currency to show a visitor. Currency is a PREFERENCE, not a location: a VPN, a proxy, a refused location prompt or a
 * roaming SIM can make every location signal wrong, so none of them is ever final.
 *   1. saved       the visitor's own choice (account or device) always wins;
 *   2. any Kenya signal (the region of the browser language "en-KE", or a connection in Kenya) -> KES;
 *   3. a connection in another country, with no Kenya signal -> USD (the only other supported currency, until more are added);
 *   4. otherwise KES, the home market. A browser language alone ("en-US", "en-GB") never moves a visitor off KES: many phones in Kenya
 *      report "en-US", and showing a Kenyan shopper dollars is the confusing mistake. Only the connection can say "not in Kenya".
 *   (sellerCurrency, when given and nothing else is known, is the shop's own currency.)
 * -> { currency, source } where source says which rule decided, so the page can say "we guessed" and offer a switch.
 */
export function resolveDisplayCurrency({ saved, locale, ipCountry, sellerCurrency } = {}) {
  if (typeof saved === "string" && saved) return { currency: currencyOf(saved), source: "saved" };
  const region = typeof locale === "string" ? /[-_]([A-Za-z]{2})\b/.exec(locale)?.[1]?.toUpperCase() ?? null : null;
  const ip = typeof ipCountry === "string" && ipCountry.trim() ? ipCountry.trim().toUpperCase() : null;
  if (region === "KE") return { currency: "KES", source: "locale" };
  if (ip === "KE") return { currency: "KES", source: "ip" };
  if (ip) return { currency: currencyForCountry(ip), source: "ip" };
  if (sellerCurrency) return { currency: currencyOf(sellerCurrency), source: "seller" };
  return { currency: DEFAULT_CURRENCY, source: "default" };
}

export { amountDigits };
