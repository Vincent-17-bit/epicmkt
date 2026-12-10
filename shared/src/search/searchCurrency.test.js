import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_SEARCH, searchProducts, parseSearch, writeSearch, presetsFor, PRICE_PRESETS_USD } from "./index.js";
import { readRates, resetMoneyDisplay, setMoneyDisplay } from "../money/index.js";

// A Kenyan shop in shillings and a Chicago shop in cents, searched by a visitor in either currency.
const rates = readRates({ base: "USD", rates: { USD: 1, KES: 129.2 }, fetchedAt: new Date().toISOString(), source: "test" });
const fx = (currency, r = rates) => ({ currency, rates: r, now: Date.now });
const item = (id, name, price, currency) => ({
  id, name, currency, regularPrice: price, pricing: { regularPrice: price, salePrice: price, savings: 0, currency }, images: [{ url: "a.png" }], videos: [], swatches: [], specs: [], highlights: [],
  business: { id: `b-${id}`, slug: `shop-${id}`, name: "Shop", town: "T", isOpen: true, verified: false, featured: false, delivery: null, currency }
});
const CATALOGUE = [
  item("kes-speaker", "Bluetooth speaker kenya", 7000, "KES"),            // KES 7,000
  item("usd-speaker", "Bluetooth speaker chicago", 5000, "USD"),          // USD 50.00, about KES 6,600
  item("usd-big", "Bluetooth speaker studio", 34900, "USD")                // USD 349.00, about KES 45,500
];
const run = (search, currency, r) => searchProducts(CATALOGUE, { ...EMPTY_SEARCH, q: "bluetooth speaker", ...search }, { fx: fx(currency, r) });
const ids = (r) => r.items.map((i) => i.id).sort();
afterEach(() => resetMoneyDisplay());

test("a visitor in KES filters by what the cards show: USD 50 is about KES 6,600", () => {
  assert.deepEqual(ids(run({ min: 6000, max: 6900 }, "KES")), ["usd-speaker"]);
  assert.deepEqual(ids(run({ min: 6900, max: 7500 }, "KES")), ["kes-speaker"]);
  assert.deepEqual(ids(run({ min: 40000 }, "KES")), ["usd-big"]);
});

test("a visitor in USD filters in dollars: KES 7,000 is about USD 54.7 and the dollar shops are exact", () => {
  assert.deepEqual(ids(run({ min: 50, max: 50 }, "USD")), ["usd-speaker"]);
  assert.deepEqual(ids(run({ min: 54, max: 60 }, "USD")), ["kes-speaker"]);
  assert.deepEqual(ids(run({ max: 100 }, "USD")), ["kes-speaker", "usd-speaker"]);
});

test("price sorts follow the visitor's currency", () => {
  assert.deepEqual(run({ sort: "price_asc" }, "KES").items.map((i) => i.id), ["usd-speaker", "kes-speaker", "usd-big"]);
  assert.deepEqual(run({ sort: "price_desc" }, "USD").items.map((i) => i.id), ["usd-big", "kes-speaker", "usd-speaker"]);
});

test("the same product objects searched in turn by visitors in each currency give each their own answer (nothing price-shaped is cached)", () => {
  for (let i = 0; i < 3; i += 1) {
    assert.deepEqual(ids(run({ min: 6000, max: 6900 }, "KES")), ["usd-speaker"]);
    assert.deepEqual(ids(run({ min: 50, max: 50 }, "USD")), ["usd-speaker"]);
  }
});

test("the price facet reports the visitor's currency, its range, and quick ranges in that currency", () => {
  const kes = run({}, "KES").facets.find((f) => f.id === "price");
  assert.equal(kes.unit, "KES");
  assert.equal(kes.bounds.min, 6600);
  assert.equal(kes.bounds.max, 46000);   // 349 x 129.2 = 45,090.8, +1% = 45,541.7, rounded up in steps of 500
  assert.ok(kes.values.every((v) => v.label.includes("KES")));
  const usd = run({}, "USD").facets.find((f) => f.id === "price");
  assert.equal(usd.unit, "USD");
  assert.equal(usd.bounds.min, 50);
  assert.equal(usd.bounds.max, 349);   // the dollar shop's own price, exact
  assert.ok(usd.values.every((v) => v.label.includes("$")), "quick ranges for a visitor in dollars are written with the symbol");
  assert.ok(usd.values.every((v) => !v.label.includes("USD")));
  assert.ok(usd.values.every((v) => PRICE_PRESETS_USD.some((p) => p.id === v.id)), "only the dollar quick ranges are offered to a visitor in dollars");
});

test("a quick range chosen in one currency is not applied to a visitor now in the other", () => {
  const usdPreset = run({ price: "usd-10-50" }, "USD");
  assert.deepEqual(ids(usdPreset), ["usd-speaker"]);
  // the same address opened by a visitor in KES: the dollar range means nothing there, so it filters nothing
  assert.deepEqual(ids(run({ price: "usd-10-50" }, "KES")), ["kes-speaker", "usd-big", "usd-speaker"]);
  assert.deepEqual(ids(run({ price: "1000-5000" }, "USD")), ["kes-speaker", "usd-big", "usd-speaker"]);
  assert.deepEqual(presetsFor("USD"), PRICE_PRESETS_USD);
  assert.equal(parseSearch(new URLSearchParams("price=usd-10-50")).price, "usd-10-50");
  assert.equal(parseSearch(new URLSearchParams("price=nonsense")).price, "");
  assert.equal(writeSearch({ ...EMPTY_SEARCH, price: "usd-10-50" }).get("price"), "usd-10-50");
});

test("with no usable rate another currency's price cannot be compared: left out of a price filter, still found otherwise", () => {
  assert.deepEqual(ids(run({ min: 1, max: 99999999 }, "KES", null)), ["kes-speaker"]);
  assert.deepEqual(ids(run({}, "KES", null)), ["kes-speaker", "usd-big", "usd-speaker"]);
});

test("without an fx the search follows the browser's own display currency, and KES with no rates is exactly as before", () => {
  assert.deepEqual(ids(searchProducts(CATALOGUE, { ...EMPTY_SEARCH, q: "bluetooth speaker", min: 6000, max: 7500 })), ["kes-speaker"]);
  setMoneyDisplay({ currency: "KES", rates });
  assert.deepEqual(ids(searchProducts(CATALOGUE, { ...EMPTY_SEARCH, q: "bluetooth speaker", min: 6000, max: 6900 })), ["usd-speaker"]);
  setMoneyDisplay({ currency: "USD" });
  assert.deepEqual(ids(searchProducts(CATALOGUE, { ...EMPTY_SEARCH, q: "bluetooth speaker", min: 50, max: 50 })), ["usd-speaker"]);
});

test("a failing search does not leave one visitor's currency behind for the next", () => {
  assert.throws(() => searchProducts(null, { ...EMPTY_SEARCH, q: "x" }, { fx: fx("USD") }));
  assert.deepEqual(ids(searchProducts(CATALOGUE, { ...EMPTY_SEARCH, q: "bluetooth speaker", min: 6000, max: 7500 })), ["kes-speaker"]);
});

test("a price limit with cents is read, a malformed one is no limit at all", () => {
  const read = (qs) => parseSearch(new URLSearchParams(qs));
  assert.equal(read("min=50&max=120.5").max, 120.5);
  assert.equal(read("min=0.99").min, 0.99);
  assert.equal(read("max=120").max, 120);
  for (const bad of ["max=120.555", "max=1e3", "max=-5", "max=abc", "max=.5", "max=5.", "max=1234567890"]) assert.equal(read(bad).max, null, bad);
  assert.equal(writeSearch({ ...EMPTY_SEARCH, min: 50, max: 120.5 }).get("max"), "120.5");
  assert.deepEqual(ids(run({ min: 50, max: 79.49 }, "USD")), ["kes-speaker", "usd-speaker"]);   // USD 50.00 and KES 7,000 (about USD 54.7) are both inside; USD 349 is not
});
