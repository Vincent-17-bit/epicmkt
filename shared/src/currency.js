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
