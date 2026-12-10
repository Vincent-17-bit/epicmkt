// A converted price is an ESTIMATE. The buyer pays the seller directly, in the seller's currency, through a card, mobile money
// or cash, and whatever they pay with adds its own spread to the mid-market rate. So an estimate:
//   - carries a small cushion (SPREAD_CUSHION) for that spread, and
//   - is rounded UP to a friendly step, never down, so it is never lower than what the buyer will really pay at the mid-market
//     rate; and the step is at most ~2% of the value, so rounding never overstates by more than that.
// A friendly number ("KES 6,500", not "KES 6,457") is also easier to read. Steps are 1, 5, 10, 50, 100, 500, 1000 ... and, for a
// currency with cents, 0.1, 0.5 down to its smallest unit.

import { currencyOf, CURRENCIES, toStored } from "./currencies.js";
import { convertMajor } from "./rates.js";

export const SPREAD_CUSHION = 0.01; // 1%
export const MAX_ROUNDING = 0.02; // an estimate is rounded up by less than 2% of itself

const STEPS = (() => {
  const out = [];
  for (let exp = -2; exp <= 9; exp += 1) out.push(10 ** exp, 5 * 10 ** exp);
  return out.sort((a, b) => a - b);
})();

/** The largest friendly step that is at most `MAX_ROUNDING` of the value and at least the currency's smallest unit. */
export function stepFor(value, code) {
  const floor = CURRENCIES[currencyOf(code)].minStep;
  const cap = value * MAX_ROUNDING;
  let step = floor;
  for (const s of STEPS) if (s >= floor && s <= cap) step = s;
  return step;
}

/** Round `value` (major units) UP to its friendly step, in whole thousandths of the step so float noise never adds a step. */
export function roundUp(value, code) {
  const step = stepFor(value, code);
  const ratio = Number((value / step).toPrecision(12));
  return Number((Math.ceil(ratio) * step).toPrecision(12));
}

/**
 * Estimate of a stored amount (in `from`) in the currency `to`.
 *   -> { stored, major, exact } with `stored` in `to`'s storage unit, or null when it cannot be converted.
 * A positive amount never becomes 0: the smallest estimate is one storage unit.
 */
export function estimate(stored, from, to, snapshot, { cushion = SPREAD_CUSHION } = {}) {
  const exact = convertMajor(stored, from, to, snapshot);
  if (exact === null) return null;
  const target = currencyOf(to);
  if (!(exact > 0)) return { stored: 0, major: 0, exact };
  const major = roundUp(exact * (1 + cushion), target);
  const asStored = Math.max(1, toStored(major, target));
  return { stored: asStored, major, exact };
}
