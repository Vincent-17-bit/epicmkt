import { formatKes } from "@epicmkt/shared";

// A shop prices in KES or USD and its item amounts are stored in that currency. The admin screens show an item's amount in its
// own shop's currency, as stored, with no conversion. Plan fees and payments are always KES and use formatKes as before.
let known = new Map();

export const setShopCurrencies = (map) => {
  known = map instanceof Map ? map : new Map();
};
export const currencyOfShop = (businessId) => (known.get(businessId) === "USD" ? "USD" : "KES");

/** "USD 10.50" for a USD shop, the usual shilling text otherwise. `empty` and `invalid` work as in formatKes. */
export function moneyOf(amount, currency = "KES", options = {}) {
  if (currency !== "USD") return formatKes(amount, options);
  if (amount === null || amount === undefined || amount === "") return options.empty ?? "";
  const n = Number(amount);
  if (!Number.isFinite(n)) return options.invalid ?? "";
  return `USD ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const itemMoney = (amount, businessId, options = {}) => moneyOf(amount, currencyOfShop(businessId), options);
