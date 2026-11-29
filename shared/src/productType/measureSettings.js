import { amountText } from "../pricing/measure.js";

export const MEASURE_UNITS = Object.freeze(["kg", "L", "m", "km", "tonne", "night", "month", "session"]);
export const PRICE_RULES = Object.freeze(["per-duration", "per-distance", "per-visit", "per-job", "quantity-packs", "tiers-by-pages", "per-model", "per-guest"]);

const positive = (n) => typeof n === "number" && Number.isFinite(n) && n > 0 && n <= 100000;
const multipleOf = (min, step) => Math.abs(Math.round(min / step) - min / step) < 1e-6;

export function checkMeasureSettings({ quantityMode, unit, min, step, priceRule }) {
  const errors = [];
  if (priceRule && !PRICE_RULES.includes(priceRule)) errors.push("Pick a price rule from the list.");
  if (quantityMode === "measure") {
    if (!MEASURE_UNITS.includes(unit)) errors.push("Pick the unit buyers count in.");
    if (!positive(min)) errors.push("The smallest amount must be more than 0.");
    if (!positive(step)) errors.push("The step must be more than 0.");
    if (positive(min) && positive(step)) {
      if (step > min) errors.push("The step cannot be bigger than the smallest amount.");
      else if (!multipleOf(min, step)) errors.push("The smallest amount must be a whole number of steps.");
    }
  }
  return errors;
}

export const measureMeaning = ({ unit, min, step }) =>
  MEASURE_UNITS.includes(unit) && positive(min) && positive(step) ? `Buyers pick ${amountText(step, unit)} at a time, from ${amountText(min, unit)}.` : "";
