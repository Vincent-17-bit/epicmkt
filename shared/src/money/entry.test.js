import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { amountToText, exampleAmount, formatShop, getShopCurrency, parseTyped, setShopCurrency, MAX_STORED } from "./index.js";
import { emptyItemForm, formFromItem, validateItemForm } from "../seller/itemForm.js";

beforeEach(() => setShopCurrency("KES"));
afterEach(() => setShopCurrency("KES"));

test("KES: shillings with up to two decimals (migration 0162), nothing else changes for a Kenyan shop", () => {
  assert.deepEqual(parseTyped("1500"), { value: 1500 });
  assert.deepEqual(parseTyped("1,500"), { value: 1500 });
  assert.deepEqual(parseTyped(" 65 "), { value: 65 });
  assert.deepEqual(parseTyped(""), { empty: true });
  assert.deepEqual(parseTyped(undefined), { empty: true });
  assert.deepEqual(parseTyped("210.99"), { value: 210.99 });
  assert.deepEqual(parseTyped("12.5"), { value: 12.5 });
  for (const bad of ["12.555", "-5", "1e3", "abc", "12 50", "KES 5"]) assert.deepEqual(parseTyped(bad), { error: true }, bad);
  assert.deepEqual(parseTyped(String(MAX_STORED)), { value: MAX_STORED });
  assert.deepEqual(parseTyped(String(MAX_STORED + 1)), { error: true });
  assert.equal(amountToText(1500), "1500");
  assert.equal(amountToText(null), "");
  assert.equal(exampleAmount(), "1500");
  assert.equal(formatShop(1500), "KES 1,500");
});

test("USD: dollars and up to two decimals, stored as whole cents with no float noise", () => {
  setShopCurrency("USD");
  assert.equal(getShopCurrency(), "USD");
  assert.deepEqual(parseTyped("49.99"), { value: 4999 });
  assert.deepEqual(parseTyped("50"), { value: 5000 });
  assert.deepEqual(parseTyped("1,299.5"), { value: 129950 });
  assert.deepEqual(parseTyped("0.1"), { value: 10 });
  assert.deepEqual(parseTyped("1.1"), { value: 110 });      // not 110.00000000000001
  assert.deepEqual(parseTyped("0.07"), { value: 7 });
  assert.deepEqual(parseTyped("19.99"), { value: 1999 });
  assert.deepEqual(parseTyped("0"), { value: 0 });
  for (const bad of ["49.999", "49.", ".5", "-1", "1e2", "$50", "50 USD", "4,9.99.1"]) assert.deepEqual(parseTyped(bad), { error: true }, bad);
  assert.deepEqual(parseTyped("99999999.99"), { value: 9999999999 });
  assert.deepEqual(parseTyped("100000000"), { error: true });
  assert.equal(amountToText(4999), "49.99");
  assert.equal(amountToText(5000), "50");
  assert.equal(amountToText(4990), "49.90");
  assert.equal(amountToText(7), "0.07");
  assert.equal(amountToText(0), "0");
  assert.equal(exampleAmount(), "49.99");
  assert.equal(formatShop(4999), "$49.99");
});

test("round trip: what a seller types is what they read back, for every cent amount of a few magnitudes", () => {
  setShopCurrency("USD");
  for (let cents = 0; cents <= 250000; cents += 137) assert.deepEqual(parseTyped(amountToText(cents)), { value: cents }, String(cents));
  for (const cents of [1, 99, 100, 101, 999999, 9999999999]) assert.deepEqual(parseTyped(amountToText(cents)), { value: cents });
});

test("an explicit currency overrides the shop's", () => {
  assert.deepEqual(parseTyped("49.99", "USD"), { value: 4999 });
  setShopCurrency("USD");
  assert.deepEqual(parseTyped("1500", "KES"), { value: 1500 });
  assert.equal(amountToText(1500, "KES"), "1500");
});

const base = { ...emptyItemForm(), name: "Studio headphones", priceType: "fixed" };

test("the item form: a USD shop types dollars and saves cents", () => {
  setShopCurrency("USD");
  const r = validateItemForm({ ...base, price: "129", salePrice: "109.65" });
  assert.equal(r.ok, true);
  assert.equal(r.value.price, 12900);
  assert.equal(r.value.salePrice, 10965);
  const range = validateItemForm({ ...base, priceType: "range", price: "10.50", priceMax: "25" });
  assert.deepEqual([range.value.price, range.value.priceMax], [1050, 2500]);
  const bad = validateItemForm({ ...base, price: "12.345" });
  assert.equal(bad.ok, false);
  assert.equal(bad.errors.price, "Enter a number such as 49.99.");
  assert.equal(validateItemForm({ ...base, price: "100", salePrice: "100" }).errors.salePrice, "The sale price must be below the regular price.");
  assert.equal(validateItemForm({ ...base, price: "100", salePrice: "99.99" }).value.salePrice, 9999);
  assert.equal(validateItemForm({ ...base, priceType: "range", price: "20", priceMax: "19.99" }).errors.priceMax, "The highest price must not be below the lowest.");
});

test("the item form: a KES shop is exactly as before, messages included", () => {
  const r = validateItemForm({ ...base, price: "1500", salePrice: "1200" });
  assert.equal(validateItemForm({ ...base, price: "1500", salePrice: "1200" }).ok, true);
  assert.deepEqual([r.value.price, r.value.salePrice], [1500, 1200]);
  assert.equal(validateItemForm({ ...base, price: "15.555" }).errors.price, "Enter a number such as 1500.");
  assert.equal(validateItemForm({ ...base, price: "1500", salePrice: "x" }).errors.salePrice, "Enter a number such as 1200.");
});

test("an item loaded into the editor shows dollars, and saving it unchanged changes nothing", () => {
  setShopCurrency("USD");
  const item = { id: "i1", name: "Studio headphones", priceType: "fixed", price: 12900, salePrice: 10965, priceMax: null, availability: "available", variants: [{ id: "v1", label: "Black", price: 13900, stock: 2 }] };
  const form = formFromItem(item);
  assert.deepEqual([form.price, form.salePrice, form.priceMax, form.variants[0].price], ["129", "109.65", "", "139"]);
  const back = validateItemForm({ ...form });
  assert.equal(back.ok, true);
  assert.deepEqual([back.value.price, back.value.salePrice], [12900, 10965]);
  assert.equal(back.value.variants[0].price, 13900);
  // and a KES item the same way
  setShopCurrency("KES");
  const kes = formFromItem({ ...item, price: 1500, salePrice: 1200, variants: [] });
  assert.deepEqual([kes.price, kes.salePrice], ["1500", "1200"]);
});
