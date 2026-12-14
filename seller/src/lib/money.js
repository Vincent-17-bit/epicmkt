import { formatKes, moneyIn } from "@epicmkt/shared";
import { useEntryCurrency, useKesPerUsd } from "./priceEntry.js";

// How the dashboard shows a price. Every price is stored in shillings; the seller picks (header chip) whether the dashboard speaks shillings
// or dollars. In dollars every shown price is a conversion at today's rate, so it carries "≈" and the shilling amount stays what is saved.
export function formatEntry(kes, entry, rate, options) {
  if (kes === null || kes === undefined || kes === "" || !Number.isFinite(Number(kes))) return formatKes(kes, options);
  return entry === "USD" ? `≈ ${moneyIn(Number(kes), "USD", rate)}` : formatKes(kes, options);
}

/** `fmt(kes)`: a stored shilling amount in the currency the seller chose for the dashboard. Re-renders the component when the choice or the rate changes. */
export function useMoney() {
  const entry = useEntryCurrency();
  const rate = useKesPerUsd();
  const fmt = (kes, options) => formatEntry(kes, entry, rate, options);
  return { entry, rate, fmt };
}
