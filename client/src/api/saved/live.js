// The Saved drawer's data: today's name, picture, price, stock and opening hours for every saved line, in two or three requests however long
// the list. Live: the read-only function public_saved_items (migration 0160); a database without it gets the same answer from public_items
// in chunks of 100. The shape matches items.getDetail (the shape the item page prices from), so lineFor gives the same number everywhere.
import { flashPrice, variantPricing } from "@epicmkt/shared";
import { supabase } from "../applications/lazySupabase.js";
import { cardOfBusiness, flashParts, pricingOf } from "../flash/shape.js";
import { withTiers } from "../flash/tiers.js";
import { chipsForShops } from "../offers/live.js";
import { CARD_COLUMNS, MISSING_FUNCTION, failure, flashForItems, itemRow, measuredBy, optionsFor, tiersFor, typeQuantities, unwrap } from "../flash/live.js";
import { emptyOptions } from "@epicmkt/shared";
import { deepInKes, isUsdShop, usdReady } from "../shopCurrency.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isLiveId = (id) => UUID.test(String(id ?? ""));
const CHUNK = 100;
const PARALLEL = 4;
const ITEM_COLUMNS = `${CARD_COLUMNS},variants,product_type_id,local_only,blocked_countries,delivery`;
const SHOP_COLUMNS = "id,slug,name,category_id,logo_path,whatsapp,phone,lat,lng,hours,exceptions,timezone,verification_level,town,county,delivery";

const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n));

// Runs `fn` over `list`, at most PARALLEL at a time.
async function pool(list, fn) {
  const out = new Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(PARALLEL, list.length) }, async () => {
    while (next < list.length) {
      const i = next++;
      out[i] = await fn(list[i]);
    }
  }));
  return out;
}

// { rows, extras } for these ids: the public_items rows that are listed, and per id { options, tiers, redirect }.
async function readRows(ids) {
  if (!ids.length) return { rows: [], extras: new Map() };
  const rpc = await supabase.rpc("public_saved_items", { p_ids: ids });
  if (!rpc.error && Array.isArray(rpc.data)) {
    const rows = [];
    const extras = new Map();
    for (const e of rpc.data) {
      if (e?.item) rows.push(e.item);
      extras.set(e.id, { options: e.options ?? null, tiers: e.tiers ?? null, redirect: e.redirect ?? null });
    }
    return { rows, extras };
  }
  if (rpc.error && !MISSING_FUNCTION.has(rpc.error.code)) throw failure(rpc.error);

  // Fallback: the function is not deployed. Same answer from the public view, then the option and tier reads only for the lines that need them.
  const rows = [];
  for (const part of chunks(ids, CHUNK)) rows.push(...(unwrap(await supabase.from("public_items").select(ITEM_COLUMNS).in("id", part)) ?? []));
  const extras = new Map();
  await pool(rows, async (row) => {
    const [options, tiers] = await Promise.all([row.has_options === true ? optionsFor(row.id) : null, tiersFor(row.id)]);
    extras.set(row.id, { options, tiers, redirect: null });
  });
  const listed = new Set(rows.map((r) => r.id));
  await pool(ids.filter((id) => !listed.has(id)), async (id) => {
    const found = await supabase.rpc("public_item_redirect", { p_item: id });
    const d = found.error ? null : found.data;
    extras.set(id, { options: null, tiers: null, redirect: d && typeof d.itemId === "string" ? d : null });
  });
  return { rows, extras };
}

/**
 * Today's data for the saved ids, in as few round trips as the data allows. Everything that does not depend on the answer to "which items
 * are these" starts at once, beside it:
 *   the items (one function call)       the shops, which the saved lines already name (hint.shopIds)
 *   the running sales of just these ids  the offers of just those shops
 * and only what needs the items' rows (the product types' quantity modes, one request) waits for them. Before, it was the items, then the
 * shops, then one request per product type, beside a read of EVERY running sale and EVERY offer of every shop in the marketplace.
 * `hint.shopIds` is only a head start: a shop the items turn out to need that was not named is read afterwards.
 */
export async function getSavedLive(ids, hint = {}) {
  await usdReady();
  const wanted = [...new Set(ids)].filter(isLiveId).slice(0, 200);
  const named = [...new Set(hint.shopIds ?? [])].filter(isLiveId);

  const shops = new Map();
  const readShops = async (list) => {
    const need = list.filter((id) => !shops.has(id));
    for (const part of chunks(need, CHUNK)) for (const b of unwrap(await supabase.from("public_businesses").select(SHOP_COLUMNS).in("id", part)) ?? []) shops.set(b.id, b);
  };
  const shopsRead = readShops(named);
  shopsRead.catch(() => {}); // awaited below, where a failure still stops the read; this only keeps it from being "unhandled" while the items load
  const liveRead = flashForItems(wanted).catch(() => ({ now: Date.now(), entries: [] }));
  const chipsRead = chipsForShops(named).catch(() => new Map());
  let { rows, extras } = await readRows(wanted);

  // An item the seller merged into another: read the one it points at too, so the line can follow it.
  const redirects = {};
  const targets = [];
  for (const id of wanted) {
    const r = extras.get(id)?.redirect;
    if (r && typeof r.itemId === "string" && !rows.some((row) => row.id === id)) {
      redirects[id] = { itemId: r.itemId, param: typeof r.param === "string" ? r.param : "" };
      if (!wanted.includes(r.itemId)) targets.push(r.itemId);
    }
  }
  let targetSales = null;
  if (targets.length) {
    const unique = [...new Set(targets)];
    targetSales = flashForItems(unique).catch(() => ({ now: Date.now(), entries: [] }));
    const more = await readRows(unique);
    rows = [...rows, ...more.rows];
    for (const [k, v] of more.extras) extras.set(k, v);
  }

  // Whatever the items need that the saved lines did not already name.
  const shopIds = [...new Set(rows.map((r) => r.business_id))];
  const unnamed = shopIds.filter((id) => !named.includes(id));
  const lateChips = unnamed.length ? chipsForShops(unnamed).catch(() => new Map()) : null;
  const modesRead = typeQuantities(rows.map((r) => r.product_type_id));
  const [, live, chipsNamed, modes, targetLive, chipsLate] = await Promise.all([shopsRead.then(() => readShops(shopIds)), liveRead, chipsRead, modesRead, targetSales, lateChips]);
  const chips = new Map([...chipsNamed, ...(chipsLate ?? [])]);
  const entries = [...live.entries, ...(targetLive?.entries ?? [])];
  const sales = new Map(entries.map((e) => [e.item.id, e]));

  const items = {};
  const cards = {};
  for (const row of rows) {
    const business = shops.get(row.business_id);
    if (!business) continue; // a shop that is not live: its lines are kept and say so
    const item = itemRow(row, business);
    const entry = sales.get(row.id);
    const discount = entry?.sale?.discount;
    const pricing = entry
      ? { ...entry.pricing, variants: variantPricing(item.variants, (price) => flashPrice(discount.type, discount.value, price)) }
      : Number.isFinite(item.regularPrice) ? pricingOf(item.regularPrice, item.regularPrice, item.priceType, item.unit, item.variants) : null;
    const card = cardOfBusiness(business, null);
    cards[business.id] = { ...card, county: business.county ?? "" };
    const raw = extras.get(row.id) ?? {};
    // A USD shop stores USD amounts: its option and quantity prices are read in shillings.
    const x = isUsdShop(row.business_id) ? { ...raw, options: deepInKes(raw.options), tiers: deepInKes(raw.tiers) } : raw;
    const options = x.options && Array.isArray(x.options.options) && Array.isArray(x.options.optionVariants) ? { ...emptyOptions(), ...x.options } : emptyOptions();
    const typeQty = modes.get(row.product_type_id) ?? { mode: null, rule: null };
    items[row.id] = withTiers({
      ...item,
      ...options,
      ...(typeQty.mode ? { quantityMode: typeQty.mode } : {}),
      ...measuredBy(item, typeQty),
      business: card,
      pricing,
      flash: entry ? flashParts(entry, live.now) : null,
      offer: chips.get(row.id) ?? null
    }, x.tiers);
  }
  // An id that came back unlisted (or whose shop is not live) is null: the drawer says "No longer available" and keeps the line.
  for (const id of wanted) if (!(id in items) && !redirects[id]) items[id] = null;
  return { items, redirects, shops: cards, now: live.now, fetchedAt: Date.now() };
}
