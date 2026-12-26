import { formatKes } from "../utils.js";
import { checkPriceTiers } from "../contracts/validators.js";
import { cents, lineTotal } from "./money.js";

export const TIER_MODES = ["whole", "graduated"];
export const TIER_LIMITS = { tiers: 10, qty: 1_000_000, price: 9_999_999_999.99 };

const TIER_KEYS = ["minQty", "maxQty", "unitPrice"];

// In the currency being shown: shillings for a KES shop, dollars for a USD shop, and whichever the shopper picked on the public site.
export const kesText = (amount) => formatKes(amount);

const isWhole = (n) => typeof n === "number" && Number.isInteger(n);

export function validateTiers(tiers, mode = "whole") {
  const errors = [];
  if (!TIER_MODES.includes(mode)) errors.push(`mode: must be one of ${TIER_MODES.join(", ")}`);
  if (!Array.isArray(tiers)) return { ok: false, errors: [...errors, ...checkPriceTiers(tiers)] };
  if (tiers.length > TIER_LIMITS.tiers) errors.push(`priceTiers: at most ${TIER_LIMITS.tiers} tiers`);
  tiers.forEach((t, i) => {
    if (t === null || typeof t !== "object" || Array.isArray(t)) return;
    for (const k of Object.keys(t)) if (!TIER_KEYS.includes(k)) errors.push(`priceTiers.${i}.${k}: not a tier field`);
    if (!("maxQty" in t)) errors.push(`priceTiers.${i}.maxQty: required (null on the last tier)`);
    if (isWhole(t.minQty) && t.minQty > TIER_LIMITS.qty) errors.push(`priceTiers.${i}.minQty: at most ${TIER_LIMITS.qty}`);
    if (isWhole(t.maxQty) && t.maxQty > TIER_LIMITS.qty) errors.push(`priceTiers.${i}.maxQty: at most ${TIER_LIMITS.qty}`);
    if (typeof t.unitPrice === "number" && (cents(t.unitPrice) !== t.unitPrice || t.unitPrice < 0.01 || t.unitPrice > TIER_LIMITS.price)) {
      errors.push(`priceTiers.${i}.unitPrice: an amount from 0.01, with at most two decimals`);
    }
  });
  errors.push(...checkPriceTiers(tiers));
  const unique = [...new Set(errors)];
  return unique.length ? { ok: false, errors: unique } : { ok: true, errors: [] };
}

export function lowestTier(...sets) {
  let best = null;
  for (const tiers of sets) {
    if (!validateTiers(tiers).ok) continue;
    const last = tiers[tiers.length - 1];
    if (!best || last.unitPrice < best.price) best = { price: last.unitPrice, minQty: last.minQty };
  }
  return best;
}

export const tierIndex = (tiers, qty) => {
  let at = 0;
  tiers.forEach((t, i) => { if (qty >= t.minQty) at = i; });
  return at;
};

export function nextTierHint(tiers, qty, adjust = (n) => n) {
  const next = tiers[tierIndex(tiers, qty) + 1];
  if (!next) return null;
  const more = thousandths(next.minQty - qty);
  const unit = adjust(next.unitPrice);
  return { from: next.minQty, more, unit, text: `Add ${more} more for ${kesText(unit)} each` };
}

const thousandths = (n) => Math.round(n * 1000) / 1000;
const isQty = (n) => typeof n === "number" && Number.isFinite(n) && n > 0 && Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6;

export function priceTiered({ tiers, mode = "whole", qty, adjust = (n) => n }) {
  const check = validateTiers(tiers, mode);
  if (!check.ok) throw new RangeError(check.errors[0]);
  if (!isQty(qty)) throw new RangeError("qty must be above 0, with at most three decimals");
  const last = mode === "whole" ? tierIndex(tiers, qty) : tiers.reduce((at, t, i) => (qty > t.minQty - 1 ? i : at), 0);
  const bands = [];
  if (mode === "whole") {
    const unit = adjust(tiers[last].unitPrice);
    bands.push({ from: tiers[last].minQty, qty, unit, subtotal: lineTotal(unit, qty) });
  } else {
    for (let i = 0; i <= last; i += 1) {
      const t = tiers[i];
      const upper = i < tiers.length - 1 ? tiers[i + 1].minQty - 1 : qty;
      const count = thousandths(Math.min(qty, upper) - (t.minQty - 1));
      const unit = adjust(t.unitPrice);
      bands.push({ from: t.minQty, qty: count, unit, subtotal: lineTotal(unit, count) });
    }
  }
  const total = cents(bands.reduce((sum, b) => sum + b.subtotal, 0));
  return {
    unit: mode === "whole" ? bands[0].unit : cents(total / qty),
    marginal: bands[bands.length - 1].unit,
    total,
    bands,
    tier: last,
    next: nextTierHint(tiers, qty, adjust)
  };
}
