import { moneyOf } from "./shopMoney.js";

// "20% off", "KES 200 off" or "Sale price KES 3,500": the same wording the demo data uses. A USD shop's amounts read in USD.
export function describeDiscount(type, value, currency = "KES") {
  if (type === "percent") return `${Number(value)}% off`;
  if (type === "amount_off") return `${moneyOf(value, currency)} off`;
  return `Sale price ${moneyOf(value, currency)}`;
}
