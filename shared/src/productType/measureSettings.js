import { amountText } from "../pricing/measure.js";
import { DEFAULT_MEASURE_STEP } from "../catalog/quantity.js";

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

export const DEFAULT_MEASURE_UNIT = "kg";

const num = (n) => (typeof n === "number" ? n : typeof n === "string" && n.trim() !== "" ? Number(n) : NaN);
const pos = (n) => (positive(num(n)) ? num(n) : null);
const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);

export const typeMeasure = (extras) => {
  const step = pos(extras?.measureStep);
  if (step === null) return null;
  return { unit: MEASURE_UNITS.includes(extras?.measureUnit) ? extras.measureUnit : null, min: pos(extras?.measureMin) ?? step, step };
};

export function resolveMeasure({ item, type } = {}) {
  const t = type && typeof type === "object" ? type : {};
  const iMin = pos(item?.measureMin);
  const iStep = pos(item?.measureStep);
  const own = iMin !== null && iStep !== null;
  const step = own ? iStep : pos(t.step) ?? DEFAULT_MEASURE_STEP;
  const min = own ? iMin : pos(t.min) ?? step;
  const unit = text(item?.unit) ?? text(t.unit) ?? DEFAULT_MEASURE_UNIT;
  return { unit, min, step, own };
}

export function checkItemMeasure({ type, min, step }) {
  const empty = (v) => v === null || v === undefined || v === "";
  if (empty(min) && empty(step)) return [];
  const step0 = pos(type?.step);
  const t = step0 === null ? null : { unit: MEASURE_UNITS.includes(type.unit) ? type.unit : null, min: pos(type.min) ?? step0, step: step0 };
  if (!t) return ["This product type has no measure, so the item cannot set its own."];
  if (empty(min) || empty(step)) return ["Set both the smallest amount and the step, or leave both empty."];
  const errors = checkMeasureSettings({ quantityMode: "measure", unit: t.unit ?? DEFAULT_MEASURE_UNIT, min: num(min), step: num(step) });
  if (errors.length) return errors;
  const wholeSteps = (n) => Math.abs(Math.round(n / t.step) - n / t.step) < 1e-6;
  if (num(step) < t.step - 1e-9) return [`The step cannot be smaller than ${amountText(t.step, t.unit)}.`];
  if (!wholeSteps(num(step))) return [`The step must be a whole number of ${amountText(t.step, t.unit)}.`];
  if (num(min) < t.min - 1e-9) return [`The smallest amount cannot be less than ${amountText(t.min, t.unit)}.`];
  if (!wholeSteps(num(min))) return [`The smallest amount must be a whole number of ${amountText(t.step, t.unit)}.`];
  return [];
}
