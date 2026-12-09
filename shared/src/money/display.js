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

import { DEFAULT_CURRENCY, currencyOf, currencyForCountry } from "./currencies.js";
import { canConvert } from "./rates.js";
import { estimate } from "./estimate.js";
import { amountDigits, formatAmount } from "./format.js";

let state = { currency: DEFAULT_CURRENCY, rates: null, now: () => Date.now() };

export const getMoneyDisplay = () => state;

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
  const original = formatAmount(stored, from, opts);
  if (stored === null || stored === undefined || stored === "") return { text: original, converted: false, stored: null, currency: from, original };
  if (!Number.isFinite(Number(stored))) return { text: original, converted: false, stored: null, currency: from, original };
  if (!isConverted(from)) return { text: original, converted: false, stored: Number(stored), currency: from, original };
  const est = estimate(Number(stored), from, state.currency, state.rates);
  if (!est) return { text: original, converted: false, stored: Number(stored), currency: from, original };
  // An estimate that lands on a whole dollar is written without cents ("≈ USD 12"); otherwise the currency's usual decimals.
  const decimals = Number.isInteger(est.major) ? 0 : opts.decimals;
  return { text: `≈ ${formatAmount(est.stored, state.currency, { ...opts, decimals })}`, converted: true, stored: est.stored, currency: state.currency, original };
}

/** The shown price as text. */
export const formatMoney = (stored, source = DEFAULT_CURRENCY, opts) => priceView(stored, source, opts).text;

/** The number only ("11.60", "6,500"), for a price shown next to its own currency label. */
export function moneyDigits(stored, source = DEFAULT_CURRENCY, opts) {
  const view = priceView(stored, source, opts);
  return { digits: view.text.replace(/^≈\s?/, "").replace(/^[A-Z]{3}\s?/, ""), currency: view.currency, converted: view.converted };
}

/** The seller's own price, never converted: for what is sent to the seller (the order message) and what the seller sees. */
export const formatNative = (stored, source = DEFAULT_CURRENCY, opts) => formatAmount(stored, source, opts);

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
