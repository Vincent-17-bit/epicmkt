// Fulfilment: which ways a buyer can get an item, for the icons on a product card. Nothing here guesses.
//
//   fulfilmentOf({ business, item }) -> ["delivery", "overseas", "pickup"] (any subset, always in that order; [] when nothing is known)
//
//   delivery   local dispatch: the shop delivers, or this item is marked delivered (item mode "custom")
//   overseas   the shop ships abroad to at least one country this item is allowed to go to
//   pickup     the buyer can collect it. Always true unless the item is marked delivered only (mode "custom"), the same rule the item page uses
//
// The seller's choices are read through the same helpers as the item page (deliveryInfo, itemDeliveryInfo, shipSummary), so a card and
// its page can never disagree. A pickup-only item gives ["pickup"]. When the shop's delivery setting did not reach the card at all (a feed
// that does not carry it) the answer is [], never a guessed "pickup": an icon is only drawn for what the seller actually said.

import { deliveryInfo } from "./delivery.js";
import { itemDeliveryInfo } from "../item/page.js";
import { shipSummary } from "./shipping.js";

export const FULFILMENT_ORDER = Object.freeze(["delivery", "overseas", "pickup"]);

const KNOWN_KEYS = ["delivery", "delivers", "offersDelivery", "overseas"];

/** Did the shop's own setting reach this card? `delivery` is an object whenever the database sent it (the shop's yes or no is in it). */
const shopKnown = (business) => Boolean(business && typeof business === "object" && KNOWN_KEYS.some((k) => business[k] !== undefined && business[k] !== null));

export function fulfilmentOf({ business, item } = {}) {
  const own = item?.deliveryOverride ?? item?.delivery ?? null;
  const ownMode = own && typeof own === "object" ? own.mode : null;
  if (!shopKnown(business) && ownMode !== "none" && ownMode !== "custom") return [];
  const info = itemDeliveryInfo(own, deliveryInfo(business));
  const ship = shipSummary({ shop: business, item });
  const out = [];
  if (info.offers) out.push("delivery");
  if (!ship.localOnly && ship.allowed.length > 0) out.push("overseas");
  if (ownMode !== "custom") out.push("pickup");
  return out.length ? out : ["pickup"];
}
