import { LABEL_SETS, amountText, formatKes, greetingProblems, labelFor, lineTotal, perUnitText, priceTiered, quantityModeOf, quantityRules, renderGreeting, slugify, sumTotals } from "@epicmkt/shared";
import { isServiceItem } from "./listing.js";
import { HIGHLIGHT_LIMIT, SPEC_GROUPS, buildSpecGroups, countRows, normalizeHighlights } from "@epicmkt/ui";

export { HIGHLIGHT_LIMIT, SPEC_GROUPS, buildSpecGroups, countRows, normalizeHighlights };

const keyOf = (label) => String(label ?? "").trim().toLowerCase();

export const variantOverrides = (variant) => (variant?.specs?.length ? variant.specs : variant?.specOverrides);

export function mergeSpecs(specs, overrides) {
  const list = Array.isArray(specs) ? specs : [];
  const extra = Array.isArray(overrides)
    ? overrides
    : overrides && typeof overrides === "object"
      ? Object.entries(overrides).map(([label, value]) => ({ label, value }))
      : [];
  let out = list.map((s) => ({ ...s }));
  for (const o of extra) {
    const key = keyOf(o?.label);
    if (!key) continue;
    const at = out.findIndex((s) => keyOf(s.label) === key);
    const blank = o.value === undefined || o.value === null || String(o.value).trim() === "";
    if (blank) out = out.filter((_, i) => i !== at);
    else if (at !== -1) out[at] = { ...out[at], value: o.value };
    else out.push({ group: o.group ?? SPEC_GROUPS[0], label: o.label, value: o.value });
  }
  return out;
}

export const specGroupsFor = ({ item, category, attributes, overrides }) =>
  buildSpecGroups({ item: overrides ? { ...item, specs: mergeSpecs(item?.specs, overrides) } : item, category, attributes });

export function stateLabels(item, overrides) {
  const specs = mergeSpecs(item?.specs, overrides);
  return Object.entries(LABEL_SETS).flatMap(([setKey, set]) => {
    const row = specs.find((s) => keyOf(s.label) === keyOf(set.label));
    const value = row ? labelFor(setKey, row.value) : null;
    return value ? [{ key: setKey, label: set.label, value }] : [];
  });
}

export const topHighlights = (groups, limit = 4) => groups.flatMap((g) => g.rows).slice(0, limit);

const isBlank = (value) => value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);


/**
 * The quantity control an item gets: { mode, rules } for a typed item whose type counts units or measures (the type says so), else null
 * and the page has no stepper (an item without a type, or a type with no quantity, is exactly as before).
 */
export function quantityInfo(item, variant = null) {
  // An item with no quantity mode is a whole-unit item (the rule in shared/quantity.js), so every product can be bought in a number.
  // Only a "none" item (the price is not per quantity) and a service with no mode of its own (booked, not counted; the product/service
  // rule is the one search uses) have none.
  const mode = quantityModeOf(item);
  if ((mode !== "units" && mode !== "measure") || (!item?.quantityMode && isServiceItem(item))) return null;
  const left = [variant?.stockLeft, item?.stockLeft].find((n) => Number.isFinite(n) && n >= 0);
  const quantity = mode === "measure" ? (item.quantity ?? { unit: item.unit ?? "kg" }) : null;
  return { mode, rules: quantityRules(mode, { quantity, stock: left ?? null }), unit: mode === "measure" ? (quantity?.unit ?? "kg") : null };
}

/**
 * What the buyer is ordering: { qty, unit (price of one), total, measure, unitLabel }. The unit price is the one the page shows (flash and
 * sale applied); quantity tiers price the whole order by their own rule. Null when there is nothing to order (no price).
 */
export function orderLine({ shown, tiers = null, info = null, qty }) {
  const one = Number.isFinite(shown?.salePrice) ? shown.salePrice : Number.isFinite(shown?.regularPrice) ? shown.regularPrice : null;
  if (one === null && !tiers) return null;
  const total = tiers ? priceTiered({ tiers: tiers.tiers, mode: tiers.mode, qty }).total : lineTotal(one, qty);
  return { qty, unit: one, total, measure: info?.mode === "measure", unitLabel: info?.unit ?? null };
}

export function choiceLines(option, variant) {
  if (option?.axes?.length) {
    return option.axes
      .map((axis) => {
        const value = axis.values?.find((v) => v.id === option.choice?.[axis.key]);
        return value ? { label: axis.label, value: value.label } : null;
      })
      .filter(Boolean);
  }
  return variant?.label ? [{ label: "Option", value: String(variant.label) }] : [];
}

const countText = (qty, word) => {
  const unit = plain(word).replace(/^per\s+/i, "").toLowerCase();
  if (!unit) return `x${qty}`;
  return `${qty} ${qty === 1 || unit.endsWith("s") ? unit : `${unit}s`}`;
};

const plain = (text) => String(text ?? "").replace(/\*/g, "").replace(/\s+/g, " ").trim();

/**
 * What a chosen delivery adds to a message: where, about how far, and the fee, then the total with delivery. `delivery` is { fee, place, distanceKm }
 * or null (pick up, or no choice made). A fee of null says it is to be confirmed.
 */
export function deliveryLines(delivery, goods) {
  if (!delivery) return [];
  const where = plain(delivery.place) || "my location";
  const far = Number.isFinite(delivery.distanceKm) ? ` (about ${Math.round(delivery.distanceKm * 10) / 10} km by road)` : "";
  const fee = Number.isFinite(delivery.fee) ? (delivery.fee === 0 ? "free" : formatKes(delivery.fee)) : "fee to be confirmed";
  const out = [`Delivery to ${where}${far}: ${fee}`];
  if (Number.isFinite(goods) && Number.isFinite(delivery.fee)) out.push(`Total with delivery: ${formatKes(sumTotals([goods, delivery.fee]))}`);
  return out;
}

/** One line naming the country when the buyer is abroad and the item may go there. */
export const shipLines = (ship) => (ship && plain(ship.country) ? [`Ship to: ${plain(ship.country)}`] : []);

export function orderMessage({ item, shop = "", choices = [], order, delivery = null, ship = null }) {
  const verb = item.kind === "service" ? "book" : "order";
  const lines = [`Hi${shop ? ` ${plain(shop)}` : ""}, I'd like to ${verb}:`, "", `*${plain(item.name)}*`];
  for (const c of choices) lines.push(`${plain(c.label)}: ${plain(c.value)}`);
  lines.push(order.measure ? `Amount: ${amountText(order.qty, order.unitLabel)}` : `Quantity: ${order.qty}`);
  if (Number.isFinite(order.unit)) lines.push(`Price: ${order.measure ? perUnitText(order.unit, order.unitLabel) : `${formatKes(order.unit)} each`}`);
  lines.push(`Total: ${formatKes(order.total)}`, ...deliveryLines(delivery, order.total), ...shipLines(ship), "", "Please confirm it is available and how I can pay and receive it.", "Sent from EpicMKT");
  return lines.join("\n");
}

export function chatMessage({ item, variant, pricing, greeting }) {
  const name = variant ? `${item.name} (${variant.label})` : item.name;
  const shown = variant ?? pricing;
  // The seller's own greeting wins when they saved a valid one. {item} and {price} are filled in; it never carries links or numbers.
  if (typeof greeting === "string" && greeting.trim() && greetingProblems(greeting).length === 0) {
    const live = shown && Number.isFinite(shown.regularPrice) ? (shown.savings > 0 ? shown.salePrice : shown.regularPrice) : null;
    const text = renderGreeting(greeting, { item: name, price: live === null ? "" : formatKes(live) });
    return text;
  }
  if (!shown || !Number.isFinite(shown.regularPrice)) return `Hi, I saw ${name} on EpicMKT`;
  // An option's own sale price (not a flash sale) says what the buyer would pay, without the flash wording.
  if (shown.plainSale) return `Hi, I saw ${name} (${formatKes(shown.savings > 0 ? shown.salePrice : shown.regularPrice)}) on EpicMKT`;
  if (shown.savings > 0) {
    return `Hi, I saw the flash sale on ${name}: ${formatKes(shown.salePrice)} (was ${formatKes(shown.regularPrice)}) on EpicMKT`;
  }
  return `Hi, I saw ${name} (${formatKes(shown.regularPrice)}) on EpicMKT`;
}

export function offerTarget(offer, business) {
  const base = `/b/${business.slug}`;
  let sectionId = null;
  if (offer.appliesTo === "section") sectionId = offer.sectionId;
  if (offer.appliesTo === "items") {
    const first = business.services?.find((svc) => offer.itemIds?.includes(svc.id) && svc.section);
    sectionId = first ? slugify(first.section) : null;
  }
  return sectionId ? `${base}?section=${encodeURIComponent(sectionId)}` : base;
}

const pad2 = (n) => String(n).padStart(2, "0");

export function countdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days}d ${hours}h`;
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
}

export function offerValueLabel(offer) {
  if (offer.valueText) return offer.valueText;
  if (offer.kind === "percent_off" && offer.value != null) return `${offer.value}% off`;
  if (offer.kind === "amount_off" && offer.value != null) return `${formatKes(offer.value)} off`;
  if (offer.kind === "freebie") return "Free gift";
  if (offer.kind === "free_service") return "Free";
  return "Offer";
}

export { offerValidity } from "@epicmkt/shared";

export function offerExpiry(remainingMs) {
  if (remainingMs == null) return null;
  const hours = Math.floor(remainingMs / 3600000);
  if (hours >= 24) return `${Math.floor(hours / 24)}d`;
  if (hours >= 1) return `${hours}h`;
  return `${Math.max(1, Math.ceil(remainingMs / 60000))}m`;
}

const AVAILABILITY = {
  available: "https://schema.org/InStock",
  by_appointment: "https://schema.org/InStock",
  limited_stock: "https://schema.org/LimitedAvailability",
  out_of_stock: "https://schema.org/OutOfStock",
  unavailable: "https://schema.org/OutOfStock"
};

export function buildItemJsonLd({ item, siteUrl, receivedAt = Date.now() }) {
  const seller = {
    "@type": "LocalBusiness",
    name: item.business.name,
    url: `${siteUrl}/b/${item.business.slug}`
  };
  const url = `${siteUrl}/b/${item.business.slug}?item=${encodeURIComponent(item.id)}`;
  const data = {
    "@context": "https://schema.org",
    "@type": item.kind === "service" ? "Service" : "Product",
    name: item.name,
    url,
    ...(item.description ? { description: item.description } : {}),
    ...(item.images?.length ? { image: item.images.map((image) => image.url) } : {})
  };
  const brand = typeof item.brand === "string" ? item.brand.trim() : "";
  if (item.kind === "service") data.provider = seller;
  if (brand) data.brand = { "@type": "Brand", name: brand };
  else if (item.kind !== "service") data.brand = { "@type": "Brand", name: item.business.name };
  const properties = (item.specs ?? [])
    .filter((spec) => spec && typeof spec.label === "string" && spec.label.trim() && !isBlank(spec.value))
    .map((spec) => ({ "@type": "PropertyValue", name: spec.label.trim(), value: String(spec.value) }));
  if (properties.length) data.additionalProperty = properties;
  if (item.pricing) {
    const common = {
      url,
      priceCurrency: "KES",
      availability: AVAILABILITY[item.availability] ?? AVAILABILITY.available,
      seller,
      ...(item.flash ? { priceValidUntil: item.flash.sale.endsAt } : {})
    };
    const { hasRange, priceMin, priceMax } = item.pricing;
    // Options priced differently: one price would be wrong, so give the range (AggregateOffer).
    data.offers = hasRange && Number.isFinite(priceMin) && Number.isFinite(priceMax) && priceMax > priceMin
      ? { "@type": "AggregateOffer", ...common, lowPrice: priceMin, highPrice: priceMax }
      : { "@type": "Offer", ...common, price: item.pricing.salePrice };
  }
  return data;
}

export { defaultVariantId } from "@epicmkt/shared";

// ---- The Saved list, sent to one shop ----

const MESSAGE_LIMIT = 3000; // the encoded text stays under this, so the link opens everywhere

/**
 * What one shop is sent: its whole list, short and easy to read in a chat. `lines` are the shop's lines that still exist, each
 * { name, optionLabel, qty, measure, unitLabel, total, service, status }. Money is each line's total (lineFor), never recalculated here.
 *   Hi Nyumbani Home Store, I found these on EpicMKT:
 *   1. *Lamp* x2 · KES 1,800
 *   2. *Cushion covers* (Grey) x2 · KES 1,600
 *   Total: KES 3,400
 *   Are they available?
 * Products first, then "To book:" and the services; one total covers the lines that have a price (none for services alone).
 * A line with no price ends "· price?"; one whose options are not chosen ends "· which option?".
 * A very long list ends "+6 more items": the list on the device keeps every line, only the message is cut.
 */
export function listMessage({ business, lines, delivery = null, ship = null }) {
  const name = plain(business?.name);
  const products = lines.filter((l) => !l.service);
  const services = lines.filter((l) => l.service);
  const open = products.length ? `Hi${name ? ` ${name}` : ""}, I found these on EpicMKT:` : `Hi${name ? ` ${name}` : ""}, I'd like to book on EpicMKT:`;
  const priced = lines.filter((l) => Number.isFinite(l.total));
  const total = sumTotals(priced.map((l) => l.total));

  const row = (l, n) => {
    let text = `${n}. *${plain(l.name)}*`;
    if (l.optionLabel) text += ` (${plain(l.optionLabel)})`;
    if (!l.service || l.counted) text += ` ${l.measure ? amountText(l.qty, l.unitLabel) : l.counted ? countText(l.qty, l.countWord) : `x${l.qty}`}`;
    if (Number.isFinite(l.total)) text += ` · ${formatKes(l.total)}`;
    else if (l.status === "choose_options" || l.status === "option_gone") text += " · which option?";
    else text += " · price?";
    return text;
  };

  const ordered = [...products, ...services];
  const closing = [];
  if (products.length && services.length) closing.push("Are they available? When are you free?");
  else if (products.length) closing.push("Are they available?");
  else closing.push("When are you free?");

  const build = (shown) => {
    const out = [open];
    let n = 0;
    let marked = false;
    for (const l of ordered.slice(0, shown)) {
      if (l.service && products.length && !marked) {
        out.push("To book:");
        marked = true;
      }
      n += 1;
      out.push(row(l, n));
    }
    if (shown < ordered.length) out.push(`+${ordered.length - shown} more item${ordered.length - shown === 1 ? "" : "s"}`);
    if ((products.length || lines.some((l) => l.counted)) && Number.isFinite(total) && priced.length) out.push(`Total: ${formatKes(total)}`);
    out.push(...deliveryLines(delivery, priced.length ? total : null), ...shipLines(ship));
    out.push(...closing);
    return out.join("\n");
  };

  let shown = ordered.length;
  let text = build(shown);
  while (shown > 1 && encodeURIComponent(text).length > MESSAGE_LIMIT) {
    shown -= 1;
    text = build(shown);
  }
  return text;
}
