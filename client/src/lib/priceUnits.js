import { useCurrencyStore } from "../stores/currency.js";

export * from "./priceFormat.js";

/** The shopper's display currency; the component re-draws when it, or today's rate, changes. */
export function useShownCurrency() {
  useCurrencyStore((s) => s.rate);
  return useCurrencyStore((s) => s.code);
}
