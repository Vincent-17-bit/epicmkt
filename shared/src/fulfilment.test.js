import test from "node:test";
import assert from "node:assert/strict";
import { fulfilmentOf } from "./fulfilment.js";

const shop = (o = {}) => ({ delivery: { offers: false, ...o } });
const overseas = { ships: true, countries: ["UG", "TZ"] };

test("nothing known about the shop draws nothing: an icon is never guessed", () => {
  assert.deepEqual(fulfilmentOf({ business: {}, item: {} }), []);
  assert.deepEqual(fulfilmentOf({}), []);
});

test("an item that says pickup only is known even when the shop's setting is missing", () => {
  assert.deepEqual(fulfilmentOf({ business: {}, item: { deliveryOverride: { mode: "none" } } }), ["pickup"]);
});

test("pickup only: just the pickup icon", () => {
  assert.deepEqual(fulfilmentOf({ business: shop(), item: {} }), ["pickup"]);
});

test("local dispatch, overseas and pickup: all three, in that order", () => {
  assert.deepEqual(fulfilmentOf({ business: shop({ offers: true, overseas }), item: {} }), ["delivery", "overseas", "pickup"]);
});

test("an item set to pickup only shows only pickup, even in a shop that delivers and ships abroad", () => {
  const item = { deliveryOverride: { mode: "none" } };
  assert.deepEqual(fulfilmentOf({ business: shop({ offers: true, overseas }), item }), ["pickup"]);
});

test("a Kenya-only item is not shown as overseas", () => {
  assert.deepEqual(fulfilmentOf({ business: shop({ offers: true, overseas }), item: { localOnly: true } }), ["delivery", "pickup"]);
});

test("an item blocked from every country the shop ships to is not overseas", () => {
  assert.deepEqual(fulfilmentOf({ business: shop({ overseas }), item: { blockedCountries: ["UG", "TZ"] } }), ["pickup"]);
});

test("an item that is delivered only drops the pickup icon", () => {
  assert.deepEqual(fulfilmentOf({ business: shop(), item: { deliveryOverride: { mode: "custom" } } }), ["delivery"]);
});

test("overseas without any country is nothing", () => {
  assert.deepEqual(fulfilmentOf({ business: shop({ overseas: { ships: true, countries: [] } }), item: {} }), ["pickup"]);
});
