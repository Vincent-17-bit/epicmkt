// Delivery: the shop says it delivers or it does not. Nothing here guesses and nothing here holds a cost.
//
//   deliveryInfo(business) -> { offers }
//
// `business` may carry the public `delivery` object ({ offers }, what public_businesses returns), the database column `delivers`, or the
// older flat names (`offersDelivery`, `delivery`). `offers` is true only when the shop explicitly says so: a missing, empty or unknown
// value is false.

const pick = (o, ...keys) => {
  for (const k of keys) if (o && o[k] !== undefined) return o[k];
  return undefined;
};

/** Only an explicit yes: `true`, "true", "yes" or 1. Missing, empty, "maybe" and garbage are all no. */
const isYes = (v) => v === true || v === 1 || (typeof v === "string" && ["true", "yes", "1"].includes(v.trim().toLowerCase()));

export function deliveryInfo(business) {
  const src = business && typeof business === "object" ? business : {};
  const d = src.delivery && typeof src.delivery === "object" ? src.delivery : null;
  return { offers: isYes(d ? d.offers : pick(src, "delivers", "offersDelivery", "delivery")) };
}
