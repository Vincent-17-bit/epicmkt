import { convertAmount, formatIn, formatKes, getKesPerUsd } from "@epicmkt/shared";
import { getAdminView } from "./displayCurrency.js";

// A shop prices in KES or USD and its item amounts are stored in that currency. The admin screens show an item's amount in its
// own shop's currency, as stored, with no conversion. Plan fees and payments are always KES and use formatKes as before.
let known = new Map();

export const setShopCurrencies = (map) => {
  known = map instanceof Map ? map : new Map();
};
export const currencyOfShop = (businessId) => (known.get(businessId) === "USD" ? "USD" : "KES");

// Dollars always show cents in the admin.
const usd = (n) => `USD ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * An item amount in its shop's currency. By default as saved ("USD 10.50" for a USD shop, the usual shilling text otherwise); when the
 * admin chose to read everything in KES or in USD it is converted at the current rate. `empty` and `invalid` work as in formatKes.
 */
export function moneyOf(amount, currency = "KES", options = {}) {
  const shop = currency === "USD" ? "USD" : "KES";
  const view = getAdminView();
  const blank = amount === null || amount === undefined || amount === "";
  if (view === "own" || view === shop || blank) {
    if (shop !== "USD") return formatKes(amount, options);
    if (blank) return options.empty ?? "";
    const n = Number(amount);
    if (!Number.isFinite(n)) return options.invalid ?? "";
    return usd(n);
  }
  const n = Number(amount);
  if (!Number.isFinite(n)) return options.invalid ?? "";
  const shown = convertAmount(n, shop, view, getKesPerUsd());
  return view === "USD" ? usd(shown) : formatIn(shown, "KES", { decimals: options.decimals ?? 2, invalid: options.invalid ?? "" });
}

export const itemMoney = (amount, businessId, options = {}) => moneyOf(amount, currencyOfShop(businessId), options);
