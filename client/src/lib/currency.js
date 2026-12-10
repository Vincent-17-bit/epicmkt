import { isCurrency, setDisplayCurrency, setKesPerUsd } from "@epicmkt/shared";

const KEY = "epicmkt.currency";

export const readCurrency = () => {
  try {
    const saved = localStorage.getItem(KEY);
    return isCurrency(saved) ? saved : "KES";
  } catch {
    return "KES";
  }
};

export const saveCurrency = (code) => {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    /* private mode: the choice lasts until the page closes */
  }
};

// Applied once at start, before anything draws: the buyer's last choice, and the rate if the build was given one.
export function initCurrency() {
  setKesPerUsd(import.meta.env?.VITE_KES_PER_USD);
  setDisplayCurrency(readCurrency());
}
