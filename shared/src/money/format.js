import { CURRENCIES, currencyOf, scaleOf } from "./currencies.js";

/**
 * "KES 1,500", "USD 49.99". A price is always written with its code, so "$" is never mistaken for another country's dollar and
 * the style matches the existing "KES 1,500". Whole amounts of a currency with cents still show their cents ("USD 50.00"), because
 * that is how a dollar price is written.
 *   - null/undefined -> `empty`; a value that is not a finite number is a data bug -> `invalid`.
 *   - `decimals` overrides the currency's usual decimals (a whole-dollar estimate may pass 0).
 */
export function formatAmount(stored, currency, { decimals, empty = "", invalid = "–" } = {}) {
  if (stored === null || stored === undefined || stored === "") return empty;
  const n = Number(stored);
  if (!Number.isFinite(n)) return invalid;
  const code = currencyOf(currency);
  const def = CURRENCIES[code];
  const places = Number.isInteger(decimals) ? decimals : def.shownDecimals;
  const major = n / scaleOf(code);
  return `${code} ${major.toLocaleString(def.locale, { minimumFractionDigits: places, maximumFractionDigits: places })}`;
}

/** The number part only ("1,500", "49.99"), for a price shown beside a separate currency label. */
export const amountDigits = (stored, currency, opts) => formatAmount(stored, currency, opts).replace(/^[A-Z]{3}\s?/, "");
