// What the Saved drawer shows, worked out from three things: the lines on this device (savedList), today's data (items.getSaved) and the
// clock. Pure: no React, no storage. Prices come from lineFor (via savedLine); nothing here multiplies a price by a quantity. Totals are
// sums of whole-KES line totals, and a line with no total is shown but left out (Part E).
import { deliveryInfo, formatMoney, itemDeliveryInfo, lineTotal, quantityRules, sumTotals, sumView } from "@epicmkt/shared";
import { coverUrl } from "@epicmkt/ui";
import { savedLine } from "../../lib/lineFor.js";
import { t } from "../../i18n/index.js";
import "../../i18n/savedDrawer.en.js";

import { fill } from "./text.js";
export { fill };

const finite = Number.isFinite;

// The item a line points at today, following a merge ("the seller combined it into another") without touching the stored line.
function resolve(entry, data) {
  const items = data?.items ?? {};
  let item = items[entry.itemId] ?? null;
  let optionParam = entry.optionParam;
  const to = !item ? data?.redirects?.[entry.itemId] : null;
  if (to) {
    item = items[to.itemId] ?? null;
    if (item) optionParam = to.param || "";
  }
  return { item, optionParam, itemId: item?.id ?? entry.itemId, redirected: Boolean(to && item) };
}

const chip = (tone, text) => ({ tone, text });

// Can the buyer choose this line's option from the list? The item has options to choose from, and the line is not one that follows a merge
// (the stored line belongs to the old item, so a choice made here would not mean what it says).
const hasChoices = (item) => Array.isArray(item?.options) && item.options.length > 0 && Array.isArray(item?.optionVariants) && item.optionVariants.length > 0;

// Has today's data said anything about this line yet? A line saved a moment ago may not be in an older answer: it draws from its snapshot
// until the next refresh, and is never called "unavailable" just because it was not asked about.
const known = (entry, data) => Boolean(data) && (entry.itemId in (data.items ?? {}) || Boolean(data.redirects?.[entry.itemId]));

/** One line, as the drawer draws it. `data` is null while nothing has loaded (and offline): then the snapshot is all there is. */
export function lineView(entry, data, { shopGone = false } = {}) {
  const snap = entry.snap ?? {};
  const service = entry.kind === "service";
  const base = {
    key: entry.key,
    entry,
    name: snap.name || "",
    // What the amounts of this line are in (the shop's currency); the drawer shows them in the visitor's.
    currency: snap.currency || "KES",
    image: snap.image || null,
    optionLabel: entry.optionLabel || "",
    service,
    businessId: entry.businessId,
    href: null,
    status: "snapshot",
    qty: entry.qty,
    total: null,
    unit: null,
    rules: null,
    mode: "units",
    chip: null,
    note: "",
    link: true,
    redirected: false,
    // The fresh item, when the buyer can choose this line's option from the list (see hasChoices); null otherwise.
    picker: null
  };

  // Offline, or the first load has not come back: draw from the snapshot, with its own price.
  if (!data || !known(entry, data)) {
    const unit = finite(snap.unit) ? snap.unit : null;
    const measure = snap.mode === "measure" && snap.measure ? snap.measure : null;
    return {
      ...base,
      unit,
      total: unit !== null ? lineTotal(unit, entry.qty) : null,
      mode: measure ? "measure" : "units",
      rules: service && !snap.counted ? null : quantityRules(measure ? "measure" : "units", { quantity: measure }),
      note: unit === null ? t("saved.askPrice") : ""
    };
  }

  const { item, optionParam, itemId, redirected } = resolve(entry, data);
  if (!item || shopGone || item.availability === "out_of_stock") {
    // Three different things, said differently: the shop is not on EpicMKT (the box says so once, the line stays quiet), the item is gone
    // from a live shop, or the item is only sold out and may be back (its page still opens). The last price the buyer saw is kept to read.
    const reason = shopGone ? "shop" : !item ? "gone" : "soldout";
    const unit = finite(snap.unit) ? snap.unit : null;
    const back = reason === "soldout";
    return {
      ...base,
      ...(back ? { name: item.name || base.name, image: coverUrl(item) || base.image, href: `/b/${encodeURIComponent(item.businessSlug || entry.businessSlug)}/i/${encodeURIComponent(entry.itemId)}${entry.optionParam ? `?v=${encodeURIComponent(entry.optionParam)}` : ""}` } : {}),
      status: "unavailable",
      reason,
      link: back,
      chip: back ? chip("warn", t("saved.chipSoldOut")) : null,
      was: unit !== null ? formatMoney(lineTotal(unit, entry.qty), base.currency) : null,
      note: "",
      qty: entry.qty
    };
  }
  const sl = savedLine({ entry: { ...entry, optionParam }, item });
  const name = item.name || base.name;
  const image = coverUrl(item) || base.image;
  const href = `/b/${encodeURIComponent(item.businessSlug || entry.businessSlug)}/i/${encodeURIComponent(itemId)}${optionParam ? `?v=${encodeURIComponent(optionParam)}` : ""}`;
  const out = { ...base, currency: item.currency || base.currency, deliveryOverride: item.deliveryOverride ?? null, localOnly: item.localOnly === true, blockedCountries: item.blockedCountries ?? [], name, image, href, service: sl.service, redirected, picker: !redirected && !sl.service && hasChoices(item) ? item : null, status: sl.status, qty: sl.qty, total: sl.status === "ok" ? sl.total : null, unit: sl.unit ?? null, mode: sl.info?.mode ?? "units", rules: sl.info?.rules ?? null, unitLabel: sl.info?.unit ?? null, priceUnit: typeof sl.shown?.unit === "string" ? sl.shown.unit : null, optionLabel: sl.option?.state === "ok" ? sl.option.label : entry.optionLabel || "", itemId };

  if (sl.status === "choose_options") {
    return { ...out, optionLabel: "", chip: null, note: finite(sl.from) ? fill("saved.fromChoose", { price: formatMoney(sl.from, out.currency) }) : t("saved.chooseOptions"), rules: null };
  }
  if (sl.status === "option_gone") return { ...out, chip: chip("bad", t("saved.optionGone")), rules: null };
  if (sl.status === "no_price") return { ...out, note: t("saved.askPrice") };

  // Something worth saying, one chip, in this order: price changed, flash sale, only a few left (the unavailable cases returned above).
  const was = snap.unit;
  const now = sl.unit;
  const flash = Boolean(item.flash);
  let c = null;
  if (flash) c = chip("flash", t("saved.chipFlash"));
  else if (!sl.tiers && finite(was) && finite(now) && now !== was && entry.optionParam === optionParam) {
    c = now < was ? chip("ok", fill("saved.chipLess", { amount: formatMoney(was - now, out.currency) })) : chip("warn", fill("saved.chipMore", { amount: formatMoney(now - was, out.currency) }));
  }
  if (!c && sl.capped) c = chip("warn", fill("saved.chipFew", { n: String(sl.capped) }));
  return { ...out, chip: c };
}

const ts = (e) => (finite(e.updatedAt) ? e.updatedAt : e.savedAt || 0);

/**
 * { groups, count, shops, total, unpriced, mayChange } for the drawer. A shop's box holds its products and services together; boxes are
 * ordered by their newest activity, so the shop the buyer just saved from is on top.
 */
export function buildView(entries, data, { stale = false } = {}) {
  const by = new Map();
  for (const e of entries) {
    if (!by.has(e.businessId)) by.set(e.businessId, []);
    by.get(e.businessId).push(e);
  }
  const groups = [];
  for (const [businessId, list] of by) {
    const shop = data?.shops?.[businessId] ?? null;
    const shopGone = Boolean(data) && !shop && list.every((e) => known(e, data));
    const lines = list.map((e) => lineView(e, data, { shopGone }));
    const first = list[0];
    let priced = 0;
    for (const l of lines) if (finite(l.total)) priced += 1;
    const subtotal = sumTotals(lines.filter((l) => finite(l.total)).map((l) => l.total));
    // One shop prices in one currency, so its lines add up in it; the text shows that sum in the visitor's currency.
    const currency = lines[0]?.currency || "KES";
    const subtotalText = sumView([{ stored: subtotal, currency }]).text;
    const name = shop?.name || first.snap?.businessName || t("saved.notListedShop");
    const slug = shop?.slug || first.businessSlug || "";
    // The lines a buyer can act on stay in the shop's box; the ones that cannot be bought are gathered in one quiet section at the bottom
    // of the list (each remembers its shop's name), so a box never carries a dead line and its subtotal is only what can be ordered.
    const buyable = lines.filter((l) => l.status !== "unavailable");
    for (const l of lines) if (l.status === "unavailable") { l.shopName = name; l.shopSlug = slug; }
    groups.push({
      businessId,
      slug,
      name,
      shop,
      shopGone,
      lines,
      buyable,
      activity: Math.max(...list.map(ts)),
      subtotal,
      currency,
      subtotalText,
      priced,
      unpriced: lines.filter((l) => ["no_price", "choose_options", "option_gone"].includes(l.status)).length
    });
  }
  // Shops that are live come first, newest activity on top; a shop that is not on EpicMKT right now sinks to the bottom, still there but out of the way.
  groups.sort((a, b) => Number(a.shopGone) - Number(b.shopGone) || b.activity - a.activity);
  const unavailable = groups.flatMap((g) => g.lines.filter((l) => l.status === "unavailable"));
  const live = groups.filter((g) => g.buyable.length > 0);
  return {
    groups,
    // The part of the list that can be ordered, and the part that cannot (see above).
    live,
    unavailable,
    liveCount: live.reduce((n, g) => n + g.buyable.length, 0),
    count: entries.length,
    shops: groups.length,
    total: sumTotals(groups.map((g) => g.subtotal)),
    // Shops may price in different currencies: the total is built from each shop's subtotal, shown in the visitor's currency.
    totalText: sumView(groups.filter((g) => g.priced > 0).map((g) => ({ stored: g.subtotal, currency: g.currency }))).text,
    unpriced: groups.reduce((s, g) => s + g.unpriced, 0),
    mayChange: stale || !data
  };
}

/** The lines a shop is sent: the ones that exist today (a line that is no longer listed is left out). */
export const sendable = (group) => group.lines.filter((l) => l.status !== "unavailable" && !group.shopGone);

/**
 * Which of a shop's saved lines are delivered and which can only be collected: each item's own setting wins, otherwise the shop's.
 * null when nothing says anything about delivery (an old payload with no delivery object and no item setting).
 */
export function groupDelivery(lines, shop) {
  const shopHas = Boolean(shop?.delivery) && typeof shop.delivery === "object";
  if (!shopHas && !lines.some((l) => l.deliveryOverride)) return null;
  const shopInfo = deliveryInfo(shop);
  const split = lines.map((l) => ({ line: l, offers: itemDeliveryInfo(l.deliveryOverride, shopInfo).offers }));
  return { deliver: split.filter((x) => x.offers).map((x) => x.line), pickup: split.filter((x) => !x.offers).map((x) => x.line) };
}
