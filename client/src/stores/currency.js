import { create } from "zustand";
import { getDisplayCurrency, setDisplayCurrency } from "@epicmkt/shared";
import { initCurrency, saveCurrency } from "../lib/currency.js";

initCurrency();

// The buyer's display currency. Prices are stored in shillings; components that format prices re-draw when this changes.
export const useCurrencyStore = create((set) => ({
  code: getDisplayCurrency(),
  setCode: (code) => {
    const next = setDisplayCurrency(code);
    saveCurrency(next);
    set({ code: next });
  }
}));
