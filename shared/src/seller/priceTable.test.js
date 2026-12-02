import { test } from "node:test";
import assert from "node:assert/strict";
import { buildChanges, changeCount, failureText, isInStock, outcome, parsePrice, rowRules, toRows, undoRows } from "./priceTable.js";

const item = (over = {}) => ({ id: "a", name: "Fade", priceType: "fixed", price: 1000, availability: "available", trackStock: false, hasOptions: false, hasTiers: false, inFlashSale: false, ...over });

test("a price is typed as plain digits, with commas, spaces or KES allowed", () => {
  for (const [text, value] of [["1200", 1200], ["1,200", 1200], ["KES 1 200.5", 1200.5], ["0.01", 0.01], ["99.99", 99.99]]) assert.deepEqual(parsePrice(text), { ok: true, value });
  for (const text of ["", " ", "abc", "-5", "0", "0.00", "12.345", "1e3", "99999999999"]) assert.equal(parsePrice(text).ok, false, text);
});

test("which cells a row lets the seller edit, and why not", () => {
  assert.deepEqual(rowRules(item()), { price: { editable: true, reason: null }, stock: { editable: true, reason: null, inStock: true } });
  assert.equal(rowRules(item({ hasTiers: true })).price.reason, "Quantity prices");
  assert.equal(rowRules(item({ hasOptions: true })).price.editable, false);
  assert.equal(rowRules(item({ hasOptions: true })).stock.editable, false);
  assert.equal(rowRules(item({ inFlashSale: true })).price.reason, "In a flash sale");
  assert.equal(rowRules(item({ priceType: "contact", price: null })).price.reason, "No fixed price");
  const counted = rowRules(item({ trackStock: true, availability: "out_of_stock" }));
  assert.deepEqual(counted.stock, { editable: false, reason: "Add a count", inStock: false });
  assert.equal(rowRules(item({ trackStock: true })).stock.editable, true);
});

test("in stock means anything but out of stock or unavailable", () => {
  assert.deepEqual(["available", "limited_stock", "by_appointment", "out_of_stock", "unavailable"].map((availability) => isInStock({ availability })), [true, true, true, false, false]);
});

test("only real changes are kept, invalid prices are listed, and locked cells are ignored", () => {
  const items = [item({ id: "a" }), item({ id: "b", name: "Beard", price: 500 }), item({ id: "c", name: "Bulk", hasTiers: true }), item({ id: "d", name: "Cut" }), item({ id: "e", name: "Wash", availability: "limited_stock" })];
  const drafts = new Map([
    ["a", { price: "1,200" }],
    ["b", { price: "500", inStock: false }],
    ["c", { price: "10", inStock: false }],
    ["d", { price: "abc" }],
    ["e", { inStock: true }]
  ]);
  const { changes, errors } = buildChanges(items, drafts);
  assert.deepEqual(changes.map((c) => [c.id, c.price?.to, c.stock?.to]), [["a", 1200, undefined], ["b", undefined, false], ["c", undefined, false]]);
  assert.equal(errors.get("d"), "Use digits, with at most two decimals.");
  assert.equal(changeCount(changes), 3);
});

test("rows for the server carry price and availability only where they changed", () => {
  const { changes } = buildChanges([item({ id: "a" }), item({ id: "b", availability: "out_of_stock" })], new Map([["a", { price: "900", inStock: false }], ["b", { inStock: true }]]));
  assert.deepEqual(toRows(changes), [{ id: "a", price: 900, availability: "out_of_stock" }, { id: "b", availability: "available" }]);
});

test("undo puts back price, sale price, availability and count exactly as the server saw them", () => {
  const applied = [
    { id: "a", before: { price: 1000, salePrice: 900, availability: "available", stockCount: 7 } },
    { id: "b", before: { price: 500, salePrice: null, availability: "limited_stock", stockCount: null } }
  ];
  assert.deepEqual(undoRows(applied), [
    { id: "a", price: 1000, salePrice: 900, availability: "available", stockCount: 7 },
    { id: "b", price: 500, salePrice: null, availability: "limited_stock" }
  ]);
});

test("the outcome names each failed row in plain words", () => {
  const changes = [{ id: "a", name: "Fade" }, { id: "b", name: "Beard" }];
  const out = outcome(changes, { affected: 1, failed: [{ id: "b", reason: "in_flash_sale" }, { id: "zz", reason: "weird" }] });
  assert.equal(out.saved, 1);
  assert.deepEqual(out.failed.map((f) => [f.name, f.text]), [["Beard", failureText("in_flash_sale")], ["Item", failureText("could_not_save")]]);
});
