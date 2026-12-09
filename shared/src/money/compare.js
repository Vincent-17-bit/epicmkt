// A price in the VISITOR's currency, in major units (what the Min and Max boxes hold): the number every price filter, price sort and price
// range compares. One function, so the home grid, the business results, the edge functions and (in SQL) fx_estimate_major cannot disagree.
//
//   same currency          -> the shop's exact price
//   another, usable rate   -> the estimate the card shows (so a card reading "≈ KES 6,600" is found by a filter up to 6,600)
//   another, no usable rate (no rates, or older than 72 h) -> null: left out of a price filter and sorted last, NEVER compared as if both
//                             numbers were in the same currency.
// `fx` is { currency, rates, now }; with none, the visitor is in the default currency with no rates.
import { DEFAULT_CURRENCY, currencyOf, toMajor } from "./currencies.js";
import { canConvert } from "./rates.js";
import { estimate } from "./estimate.js";

export function comparablePrice(stored, source, fx) {
  if (stored === null || stored === undefined || stored === "") return null;
  const n = Number(stored);
  if (!Number.isFinite(n)) return null;
  const from = currencyOf(source);
  const to = currencyOf(fx?.currency ?? DEFAULT_CURRENCY);
  if (from === to) return toMajor(n, from);
  const now = typeof fx?.now === "function" ? fx.now() : Date.now();
  if (!canConvert(fx?.rates ?? null, from, to, now)) return null;
  return estimate(n, from, to, fx.rates)?.major ?? null;
}
