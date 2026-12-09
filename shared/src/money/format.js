import { CURRENCIES, currencyOf, scaleOf, symbolOf } from "./currencies.js";

/**
 * "KES 1,500", "$49.99". A currency with a symbol is written with it, in front and with no space ("$49.99"); one without is written with its code and a
 * space ("KES 1,500"). Whole amounts of a currency with cents still show their cents ("$50.00"), because that is how a dollar price is written.
 *   - null/undefined -> `empty`; a value that is not a finite number is a data bug -> `invalid`.
 *   - `decimals` overrides the currency's usual decimals (a whole-dollar estimate may pass 0).
 *   - `symbol: false` writes the code instead ("USD 49.99"): for what is sent to a seller, where a price must never be ambiguous.
 */
export function formatStored(stored, currency, { decimals, empty = "", invalid = "–", symbol = true } = {}) {
  if (stored === null || stored === undefined || stored === "") return empty;
  const n = Number(stored);
  if (!Number.isFinite(n)) return invalid;
  const code = currencyOf(currency);
  const def = CURRENCIES[code];
  const places = Number.isInteger(decimals) ? decimals : def.shownDecimals;
  const major = n / scaleOf(code);
  const digits = major.toLocaleString(def.locale, { minimumFractionDigits: places, maximumFractionDigits: places });
  const sym = symbol ? symbolOf(code) : null;
  return sym ? `${sym}${digits}` : `${code} ${digits}`;
}

/** The number part only ("1,500", "49.99"), for a price shown beside a separate currency label. */
export const amountDigits = (stored, currency, opts) => formatStored(stored, currency, opts).replace(/^[A-Z]{3}\s?/, "").replace(/^\$/, "");
