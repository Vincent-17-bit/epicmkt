import { formatIn, inCurrency } from "@epicmkt/shared";

// Plan fees, payments, credit and receipts are always in Kenya shillings (M-Pesa takes nothing else). They never follow the shop's
// currency or the currency the seller chose to read prices in, or a payment instruction would show an amount that cannot be paid.

/** "Free" at zero, "" when it is not a number, otherwise the amount in shillings. */
export function formatPrice(amount) {
  if (!Number.isFinite(amount)) return "";
  if (amount === 0) return "Free";
  return formatIn(amount, "KES");
}

/** Builds billing text with the shared helpers, which format through the reader's currency, as plain shillings. */
export const inKes = (fn) => inCurrency("KES", fn);
