export const MAX_TABLE_ROWS = 500;
const MIN_PRICE = 0.01;
const MAX_PRICE = 9999999999.99;

const REASONS = {
  not_found: "This item is no longer in your shop.",
  no_fixed_price: "This item has no fixed price. Change it in the item.",
  has_options: "Prices and stock are set per option. Change them in the item.",
  has_tiers: "This item has quantity prices. Change them in the item.",
  in_flash_sale: "It is in a flash sale, so its price is locked until the sale ends.",
  invalid_price: "Enter a price between 0.01 and 9,999,999,999.99.",
  needs_count: "It counts its stock. Add a count in Back in stock.",
  invalid_availability: "That stock setting is not allowed.",
  could_not_save: "It could not be saved. Try it again."
};

export const failureText = (reason) => REASONS[reason] ?? REASONS.could_not_save;

export const parsePrice = (text) => {
  const raw = String(text ?? "").trim().replace(/^kes\s*/i, "").replace(/[,\s]/g, "");
  if (raw === "") return { ok: false, message: "Enter a price." };
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return { ok: false, message: "Use digits, with at most two decimals." };
  const value = Math.round(Number(raw) * 100) / 100;
  if (value < MIN_PRICE) return { ok: false, message: "The price must be above 0." };
  if (value > MAX_PRICE) return { ok: false, message: "That price is too large." };
  return { ok: true, value };
};

export const isInStock = (item) => !["out_of_stock", "unavailable"].includes(item.availability);

export const rowRules = (item) => {
  let price = { editable: true, reason: null };
  if (item.hasOptions) price = { editable: false, reason: "Per option" };
  else if (item.hasTiers) price = { editable: false, reason: "Quantity prices" };
  else if (item.inFlashSale) price = { editable: false, reason: "In a flash sale" };
  else if (!["fixed", "from"].includes(item.priceType) || item.price === null || item.price === undefined) price = { editable: false, reason: "No fixed price" };
  const inStock = isInStock(item);
  let stock = { editable: true, reason: null, inStock };
  if (item.hasOptions) stock = { editable: false, reason: "Per option", inStock };
  else if (item.trackStock && !inStock) stock = { editable: false, reason: "Add a count", inStock };
  return { price, stock };
};

export const buildChanges = (items, drafts) => {
  const changes = [];
  const errors = new Map();
  for (const item of items) {
    const draft = drafts.get(item.id);
    if (!draft) continue;
    const rules = rowRules(item);
    const change = { id: item.id, name: item.name };
    if (draft.price !== undefined && rules.price.editable) {
      const parsed = parsePrice(draft.price);
      if (!parsed.ok) errors.set(item.id, parsed.message);
      else if (parsed.value !== item.price) change.price = { from: item.price, to: parsed.value };
    }
    if (draft.inStock !== undefined && rules.stock.editable && draft.inStock !== rules.stock.inStock) {
      change.stock = { from: rules.stock.inStock, to: draft.inStock };
    }
    if (change.price || change.stock) changes.push(change);
  }
  return { changes, errors };
};

export const toRows = (changes) =>
  changes.map((c) => ({
    id: c.id,
    ...(c.price && { price: c.price.to }),
    ...(c.stock && { availability: c.stock.to ? "available" : "out_of_stock" })
  }));

export const undoRows = (applied) =>
  applied.map((a) => ({
    id: a.id,
    price: a.before.price,
    salePrice: a.before.salePrice,
    availability: a.before.availability,
    ...(a.before.stockCount !== null && a.before.stockCount !== undefined && { stockCount: a.before.stockCount })
  }));

export const outcome = (changes, result) => {
  const names = new Map(changes.map((c) => [c.id, c.name]));
  const failed = (result.failed ?? []).map((f) => ({ id: f.id, name: names.get(f.id) ?? "Item", reason: f.reason, text: failureText(f.reason) }));
  return { saved: result.affected ?? 0, failed };
};

export const changeCount = (changes) => changes.reduce((n, c) => n + (c.price ? 1 : 0) + (c.stock ? 1 : 0), 0);
