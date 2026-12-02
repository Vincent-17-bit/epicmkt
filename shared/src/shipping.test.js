import { test } from "node:test";
import assert from "node:assert/strict";
import { checkItemShipping, checkShipping, cleanCountries, itemShipping, overseasInfo, shipQuote, showsOverseasChip } from "./shipping.js";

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
  assert.equal(showsOverseasChip({ overseas: { ships: false, countries: ["ZA"] } }), false);
  assert.equal(showsOverseasChip(shop), true);
});

test("a Kenya only item hides the chip and is blocked abroad (Kensalt in South Africa)", () => {
  assert.equal(showsOverseasChip(shop, kensalt), false);
  assert.equal(shipQuote({ shop, item: kensalt, country: "ZA" }).kind, "blocked");
  assert.equal(shipQuote({ shop, item: kensalt, country: "KE" }).kind, "local");
});

test("an item can exclude single countries", () => {
  assert.equal(shipQuote({ shop, item: rice, country: "ZA" }).kind, "blocked");
  assert.equal(shipQuote({ shop, item: rice, country: "IN" }).kind, "overseas");
});

test("a country the shop does not ship to is unserved; no country is unknown", () => {
  assert.equal(shipQuote({ shop, country: "BR" }).kind, "unserved");
  assert.equal(shipQuote({ shop, country: "BR" }).name, "Brazil");
  assert.equal(shipQuote({ shop, country: null }).kind, "unknown");
  assert.equal(shipQuote({ shop: {}, country: "QA" }).kind, "unserved");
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
  assert.equal(shipQuote({ shop: publicShop, country: "QA" }).kind, "overseas");
  assert.equal(shipQuote({ shop: publicShop, country: "BR" }).kind, "unserved");
});
