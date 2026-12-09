// What a seller TYPES, and what is stored. The seller's screens show and accept amounts in the shop's own currency: "49.99" for a USD shop,
// "1500" for a KES shop. The database holds whole storage units (cents, shillings: see currencies.js). These two functions are the only
// place the two meet in the editor.
//
//   parseTyped("49.99", "USD")  -> { value: 4999 }        parseTyped("1,500", "KES") -> { value: 1500 }
//   parseTyped("")              -> { empty: true }         parseTyped("49.999", "USD") -> { error: true }   (a third decimal is not a price)
//   amountToText(4999, "USD")    -> "49.99"                 amountToText(5000, "USD") -> "50"      amountToText(1500, "KES") -> "1500"
//
// KES keeps its rule (migration 0162: shillings with up to two decimals, "210.99"), so nothing about a Kenyan shop's screens changes.
import { currencyOf, scaleOf } from "./currencies.js";
import { getShopCurrency } from "./display.js";

export const MAX_STORED = 9999999999.99;

export function parseTyped(raw, currency = getShopCurrency()) {
  const code = currencyOf(currency);
  const text = String(raw ?? "").replace(/,/g, "").trim();
  if (text === "") return { empty: true };
  const scale = scaleOf(code);
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return { error: true };
  // KES is stored in shillings (cents are the decimals); USD in cents. Through a string, so "1.1" x 100 is 110, not 110.00000000000001.
  const [whole, frac = ""] = text.split(".");
  const value = scale === 1 ? Number(text) : Number(`${whole}${frac.padEnd(2, "0")}`);
  return value > MAX_STORED ? { error: true } : { value };
}

/** A stored amount as the seller reads and edits it: no thousands separators, cents only when there are some ("50", "49.99", "49.90"). */
export function amountToText(stored, currency = getShopCurrency()) {
  if (stored === null || stored === undefined || stored === "") return "";
  const n = Number(stored);
  if (!Number.isFinite(n)) return "";
  const scale = scaleOf(currency);
  if (scale === 1) return String(n);
  const text = (n / scale).toFixed(2);
  return text.endsWith(".00") ? text.slice(0, -3) : text;
}

/** "1500" or "49.99": the example in "Enter a number such as ...", in the shop's currency. */
export const exampleAmount = (currency = getShopCurrency(), shillings = 1500) => (scaleOf(currency) === 1 ? String(shillings) : "49.99");
