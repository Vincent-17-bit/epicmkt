import { create } from "zustand";
import { getDisplayCurrency, getKesPerUsd, setDisplayCurrency, subscribeCurrency } from "@epicmkt/shared";
import { initCurrency, refreshRate, saveCurrency } from "../lib/currency.js";

initCurrency();

// The buyer's display currency. Prices are stored in shillings; components that format prices re-draw when this changes.
export const useCurrencyStore = create((set) => ({
  code: getDisplayCurrency(),
  rate: getKesPerUsd(),
  setCode: (code) => {
    const next = setDisplayCurrency(code);
    saveCurrency(next);
    set({ code: next });
  }
}));

// When today's rate arrives, every price on screen is drawn again with it.
subscribeCurrency(() => {
  const { code, rate } = useCurrencyStore.getState();
  if (code !== getDisplayCurrency() || rate !== getKesPerUsd()) useCurrencyStore.setState({ code: getDisplayCurrency(), rate: getKesPerUsd() });
});
if (typeof window !== "undefined" && import.meta.env?.MODE !== "test") {
  const later = window.requestIdleCallback ?? ((run) => setTimeout(run, 2500));
  later(() => refreshRate(), { timeout: 5000 });
}
