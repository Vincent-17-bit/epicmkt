// Display currency. The public site handles every price in Kenya shillings; a buyer can choose to see them in another currency.
// A shop prices in KES or USD and its amounts are stored in that currency; the public site converts a USD shop's amounts to
// shillings (inKes / scalePrices) as it reads them, so search, sorting and filters compare like with like.
// The seller site works in the shop's own currency: it calls setStoredCurrency so formatKes shows amounts as stored.
//
// The USD rate is "shillings per 1 US dollar". It is a placeholder until the admin sets it (see DEFAULT_KES_PER_USD).

export const CURRENCIES = ["KES", "USD"];

// Placeholder rate, used until the app is given a real one with setKesPerUsd. Do not rely on it for money that changes hands.
export const DEFAULT_KES_PER_USD = 129;

let display = "KES";
let stored = "KES"; // the currency the amounts passed to formatKes / fromKes are in
let kesPerUsd = DEFAULT_KES_PER_USD;
const listeners = new Set();
const tell = () => listeners.forEach((fn) => fn());

export const isCurrency = (code) => CURRENCIES.includes(code);
export const getDisplayCurrency = () => display;
export const getKesPerUsd = () => kesPerUsd;
export const getStoredCurrency = () => stored;

/** The seller site: amounts are in the shop's own currency. The public site never calls this (its amounts are shillings). */
export function setStoredCurrency(code) {
  if (!isCurrency(code) || code === stored) return stored;
  stored = code;
  tell();
  return stored;
}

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

// A stored amount (shillings on the public site) to an amount in a currency (the display currency by default).
export const fromKes = (amount, to = display) => {
  const n = Number(amount);
  if (stored === to) return n;
  return to === "USD" ? n / kesPerUsd : n * kesPerUsd;
};

// An amount in a currency to the stored currency.
export const toKes = (amount, from = display) => {
  const n = Number(amount);
  if (stored === from) return n;
  return from === "USD" ? n * kesPerUsd : n / kesPerUsd;
};

/** An amount in one currency as an amount in another, at a rate (shillings per dollar). Same currency, or a bad amount, comes back as it is. */
export function convertAmount(amount, from, to, rate = kesPerUsd) {
  const n = Number(amount);
  if (!Number.isFinite(n) || from === to || !isCurrency(from) || !isCurrency(to)) return n;
  return to === "USD" ? n / Number(rate) : n * Number(rate);
}

/** An amount a shop typed in its own currency, as shillings to the cent. Shillings and empty values pass through unchanged. */
export function inKes(amount, currency, rate = kesPerUsd) {
  if (amount === null || amount === undefined || amount === "") return amount;
  const n = Number(amount);
  if (!Number.isFinite(n)) return amount;
  return currency === "USD" ? Math.round(n * Number(rate) * 100) / 100 : n;
}

/** A copy of `row` with the named money fields converted from the shop's currency to shillings. A KES shop's row is returned as it is. */
export function scalePrices(row, keys, currency, rate = kesPerUsd) {
  if (currency !== "USD" || !row || typeof row !== "object") return row;
  const out = { ...row };
  for (const k of keys) if (k in out) out[k] = inKes(out[k], currency, rate);
  return out;
}

/**
 * Runs `fn` with amounts read and shown as plain `code` (no conversion), then puts the currencies back. For text built in one go from
 * amounts that are always in one currency, such as plan fees and payments, which are in shillings whatever the reader chose to see.
 */
export function inCurrency(code, fn) {
  const before = [display, stored];
  display = code;
  stored = code;
  try {
    return fn();
  } finally {
    [display, stored] = before;
  }
}

export const resetCurrencyForTests = () => {
  display = "KES";
  stored = "KES";
  kesPerUsd = DEFAULT_KES_PER_USD;
};

// ---- The readout under a price box ------------------------------------------------------------------------------------
// A shop prices in KES or in USD and amounts are stored as typed, in that currency. Under a price box the seller sees what the
// amount comes to in the other currency, at the current rate. It is only a readout; nothing is converted or saved from it.

const AMOUNT = /^\d+(?:\.\d{1,2})?$/;

/** "USD 10.00" or "KES 1,290.50": an amount in the given currency, with cents (KES drops ".00"). */
export function moneyIn(amount, currency) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return "";
  const r = Number(n.toFixed(2));
  const places = currency === "USD" || !Number.isInteger(r) ? 2 : 0;
  return `${currency} ${r.toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: 2 })}`;
}

/** What an amount typed in `currency` comes to in the other currency: "≈ USD 0.39". "" when nothing usable is typed. */
export function otherCurrencyNote(text, currency = "KES", rate = kesPerUsd) {
  const clean = String(text ?? "").replace(/,/g, "").trim();
  if (!AMOUNT.test(clean) || Number(clean) <= 0) return "";
  const n = Number(clean);
  return currency === "USD" ? `≈ ${moneyIn(n * Number(rate), "KES")}` : `≈ ${moneyIn(n / Number(rate), "USD")}`;
}
