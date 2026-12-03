import { test } from "node:test";
import assert from "node:assert/strict";
import { checkItemShipping, checkShipping, cleanCountries, itemShipping, overseasInfo, shipSummary } from "./shipping.js";

const shop = { overseas: { ships: true, countries: ["ZA", "IN", "ke", "XX", "IN"] } };
const kensalt = { local_only: true };
const rice = { blocked_countries: ["ZA"] };

test("countries are cleaned: valid codes only, once each, Kenya dropped", () => {
  assert.deepEqual(cleanCountries(["za", "ZA", "XX", "KE", "in"]), ["ZA", "IN"]);
  assert.deepEqual(overseasInfo(shop).countries, ["ZA", "IN"]);
});

test("a shop that does not ship overseas shows nothing", () => {
  assert.equal(overseasInfo({}).ships, false);
  assert.equal(overseasInfo({ overseas: { ships: true, countries: [] } }).ships, false);
});

test("a shop that ships lists its countries; one that does not lists none", () => {
  assert.deepEqual(shipSummary({ shop }).allowed, ["ZA", "IN"]);
  assert.deepEqual(shipSummary({ shop: {} }), { localOnly: false, allowed: [], blocked: [], note: "" });
});

test("a Kenya only item (Kensalt) is just Kenya only, whatever the shop ships", () => {
  assert.deepEqual(shipSummary({ shop, item: kensalt }), { localOnly: true, allowed: [], blocked: [], note: "" });
});

test("an item can exclude countries: they leave the allowed list and are named as blocked", () => {
  const r = shipSummary({ shop, item: rice });
  assert.deepEqual([r.allowed, r.blocked], [["IN"], ["ZA"]]);
});

test("exclusions show even when the shop does not ship overseas", () => {
  assert.deepEqual(shipSummary({ shop: {}, item: rice }).blocked, ["ZA"]);
});

test("validation", () => {
  assert.deepEqual(checkShipping({ ships: true, countries: [] }), ["countries_required"]);
  assert.deepEqual(checkShipping({ ships: true, countries: ["ZA"] }), []);
  assert.deepEqual(checkShipping({ ships: true, countries: ["ZZ"] }).includes("invalid_countries"), true);
  assert.deepEqual(checkItemShipping({ localOnly: true, blocked: ["ZA"] }), []);
  assert.deepEqual(checkItemShipping({ localOnly: "yes" }), ["invalid_local_only"]);
  assert.deepEqual(itemShipping({ localOnly: true, blockedCountries: ["za"] }), { localOnly: true, blocked: ["ZA"] });
});

test("the public shop carries it inside delivery, and a shop that does not deliver locally can still ship overseas", () => {
  const publicShop = { delivery: { offers: false, overseas: { ships: true, countries: ["QA"], note: "" } } };
  assert.equal(overseasInfo(publicShop).ships, true);
  assert.deepEqual(shipSummary({ shop: publicShop }).allowed, ["QA"]);
});

test("an item set to pickup only is never shipped abroad, whichever shape carries it", () => {
  const shop = { overseas: { ships: true, countries: ["TZ"] } };
  for (const item of [{ delivery: { mode: "none" } }, { deliveryOverride: { mode: "none" } }]) {
    assert.equal(itemShipping(item).localOnly, true);
    assert.equal(shipSummary({ shop, item }).localOnly, true);
  }
  const delivered = { deliveryOverride: { mode: "custom" } };
  assert.deepEqual(shipSummary({ shop, item: delivered }).allowed, ["TZ"]);
});
