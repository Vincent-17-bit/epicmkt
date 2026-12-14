// Display currency. Every price is stored in Kenya shillings; a buyer can choose to see them in another currency.
// Conversion is for display only: carts, orders, search filters and structured data stay in KES.
//
// The USD rate is "shillings per 1 US dollar". It is a placeholder until the admin sets it (see DEFAULT_KES_PER_USD).

export const CURRENCIES = ["KES", "USD"];

// Placeholder rate, used until the app is given a real one with setKesPerUsd. Do not rely on it for money that changes hands.
export const DEFAULT_KES_PER_USD = 129;

let display = "KES";
let kesPerUsd = DEFAULT_KES_PER_USD;
const listeners = new Set();
const tell = () => listeners.forEach((fn) => fn());

export const isCurrency = (code) => CURRENCIES.includes(code);
export const getDisplayCurrency = () => display;
export const getKesPerUsd = () => kesPerUsd;

export function setDisplayCurrency(code) {
  if (!isCurrency(code) || code === display) return display;
  display = code;
  tell();
  return display;
}

export function setKesPerUsd(rate) {
  const n = Number(rate);
  if (!Number.isFinite(n) || n <= 0 || n === kesPerUsd) return kesPerUsd;
  kesPerUsd = n;
  tell();
  return kesPerUsd;
}

export const subscribeCurrency = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

// Amount in KES to amount in a currency (the display currency by default).
export const fromKes = (amount, to = display) => (to === "USD" ? Number(amount) / kesPerUsd : Number(amount));

// Amount in a currency to KES.
export const toKes = (amount, from = display) => (from === "USD" ? Number(amount) * kesPerUsd : Number(amount));

export const resetCurrencyForTests = () => {
  display = "KES";
  kesPerUsd = DEFAULT_KES_PER_USD;
};

// ---- Entering a price in either currency ------------------------------------------------------------------------------
// A seller can type a price in shillings or in dollars. The platform stores shillings (to the cent), so a dollar amount is
// converted once, when it is typed, at the rate in use. The other currency is only ever a readout.

const AMOUNT = /^\d+(?:\.\d{1,2})?$/;
const trimmed = (n) => String(Number(n.toFixed(2)));

/** Text the seller typed in `currency` -> the shilling text to store. Text that is not a plain amount comes back unchanged, so validation can flag it. */
export function entryToKes(text, currency = "KES", rate = kesPerUsd) {
  const raw = String(text ?? "");
  if (currency !== "USD") return raw;
  const clean = raw.replace(/,/g, "").trim();
  if (clean === "" || !AMOUNT.test(clean)) return raw;
  return trimmed(Math.round(Number(clean) * Number(rate) * 100) / 100);
}

/** Stored shilling text -> what to show in the entry currency (two decimals for dollars). Anything that is not an amount comes back unchanged. */
export function kesToEntry(text, currency = "KES", rate = kesPerUsd) {
  const raw = String(text ?? "");
  if (currency !== "USD") return raw;
  const clean = raw.replace(/,/g, "").trim();
  if (clean === "" || !AMOUNT.test(clean)) return raw;
  return Number((Number(clean) / Number(rate)).toFixed(2)).toFixed(2);
}

/** "USD 10.00" or "KES 1,290.50" for an amount in shillings, in the given currency, always with cents when it has them. */
export function moneyIn(kes, currency, rate = kesPerUsd) {
  const n = currency === "USD" ? Number(kes) / Number(rate) : Number(kes);
  if (!Number.isFinite(n)) return "";
  const r = Number(n.toFixed(2));
  const places = currency === "USD" || !Number.isInteger(r) ? 2 : 0;
  return `${currency} ${r.toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: 2 })}`;
}

/** The readout under a price box: what the typed amount is in the other currency. "" when nothing usable is typed. */
export function otherCurrencyNote(kesText, entry = "KES", rate = kesPerUsd) {
  const clean = String(kesText ?? "").replace(/,/g, "").trim();
  if (!AMOUNT.test(clean) || Number(clean) <= 0) return "";
  return `≈ ${moneyIn(Number(clean), entry === "USD" ? "KES" : "USD", rate)}`;
}
