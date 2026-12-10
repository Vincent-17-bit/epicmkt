// Currencies a shop can price in, and how an amount is STORED.
//
// The pricing core (pricing.js, pricing/money.js) is integer-only: every amount is a whole number of the currency's storage
// unit, rounded half up, never a fraction. That guarantee is kept for every currency by giving each one a storage unit:
//
//   KES  scale 1    1 stored = 1 shilling. Existing data is untouched (migration 0161: whole shillings).
//   USD  scale 100  1 stored = 1 cent.     $49.99 is stored as 4999, so tiers, sale prices and offers stay exact integers.
//
// major units = stored / scale. Nothing outside this folder should divide by 100 itself.
//
// `shownDecimals` is how many decimals a PRICE is written with. A shilling price is written whole ("KES 1,500"); a dollar
// price keeps its cents ("USD 49.99"). `estimateStep` is the smallest step an ESTIMATE (a converted price) is rounded to.

export const DEFAULT_CURRENCY = "KES";

export const CURRENCIES = Object.freeze({
  // `symbol` is how a price is written for people ("$49.99"); a currency without one is written with its code ("KES 1,500"). Messages to a seller always use the
  // code, so a price in a transaction is never ambiguous (a dollar is also Canadian, Australian ...).
  KES: Object.freeze({ code: "KES", name: "Kenyan shilling", scale: 1, shownDecimals: 0, minStep: 1, locale: "en-KE", country: "KE", symbol: null }),
  USD: Object.freeze({ code: "USD", name: "US dollar", scale: 100, shownDecimals: 2, minStep: 0.01, locale: "en-US", country: "US", symbol: "$" })
});

export const SUPPORTED_CURRENCIES = Object.freeze(Object.keys(CURRENCIES));

export const isSupportedCurrency = (code) => typeof code === "string" && Object.hasOwn(CURRENCIES, code);

/** A currency code the app can use: a supported one as given (any case), otherwise the default. Never throws. */
export const currencyOf = (code) => {
  const up = typeof code === "string" ? code.trim().toUpperCase() : "";
  return isSupportedCurrency(up) ? up : DEFAULT_CURRENCY;
};

export const scaleOf = (code) => CURRENCIES[currencyOf(code)].scale;

/** "$" for USD, null for a currency written with its code. */
export const symbolOf = (code) => CURRENCIES[currencyOf(code)].symbol ?? null;

/** What stands in front of a number as a short label: the symbol where there is one, else the code ("$", "KES"). */
export const labelOf = (code) => symbolOf(code) ?? currencyOf(code);

/** Stored integer -> major units (a number such as 49.99). */
export const toMajor = (stored, code) => Number(stored) / scaleOf(code);

/** Major units (49.99, or "49.99" typed by a seller) -> stored integer, half up. null when it is not a usable amount. */
export const toStored = (major, code) => {
  if (major === null || major === undefined || major === "") return null;
  const n = Number(major);
  if (!Number.isFinite(n) || n < 0) return null;
  const scale = scaleOf(code);
  // Scale through a decimal string so 1.005 x 100 is 101 (what a person typing it means), not 100 (binary float noise).
  return Math.round(Number((n * scale).toPrecision(15)));
};

/**
 * Where a currency is the natural default for a country. Only the supported currencies exist, so every other country
 * falls back to USD: a buyer in Uganda sees dollars until UGX is added, which is better than guessing KES.
 */
export const currencyForCountry = (country) => {
  const cc = typeof country === "string" ? country.trim().toUpperCase() : "";
  if (cc === "KE") return "KES";
  return cc ? "USD" : null;
};
