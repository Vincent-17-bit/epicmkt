import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDeliveryBands, cleanBands, deliveryInfo, deliveryQuote, deliveryReach } from "./delivery.js";
import { itemDeliveryInfo } from "./item/page.js";

const at = (roadKm) => ({ lat: (roadKm / 1.3) / 111.195, lng: 35 });
const shop = (bands, extra = {}) => ({ lat: 0, lng: 35, delivery: { offers: true, bands, minOrder: 500, ...extra } });
const kisumu = shop([{ upToKm: 10, fee: 100 }, { upToKm: 25, fee: 150 }]);
const quote = (business, buyer, subtotal = 1000) => {
  const info = deliveryInfo(business);
  return deliveryQuote(info, deliveryReach(business, buyer), subtotal);
};

test("bands are cleaned: sorted, positive, no duplicates, six at most", () => {
  assert.deepEqual(cleanBands([{ upToKm: 25, fee: 150 }, { upToKm: 10, fee: 100 }, { upToKm: 10, fee: 90 }, { upToKm: 0, fee: 5 }, { upToKm: 5, fee: -1 }, { upToKm: "x", fee: 1 }]), [{ upToKm: 10, fee: 100 }, { upToKm: 25, fee: 150 }]);
  assert.deepEqual(cleanBands(null), []);
  assert.equal(cleanBands(Array.from({ length: 9 }, (_, i) => ({ upToKm: i + 1, fee: 10 }))).length, 6);
});

test("with bands the last one is the limit and no flat fee is read", () => {
  const info = deliveryInfo(shop([{ upToKm: 10, fee: 100 }, { upToKm: 25, fee: 150 }], { fee: 999, radiusKm: 3 }));
  assert.equal(info.radiusKm, 25);
  assert.equal(info.fee, null);
});

test("a shop with no bands keeps its radius and flat fee exactly as before", () => {
  const old = shop([], { fee: 200, radiusKm: 8 });
  assert.equal(deliveryInfo(old).bands, undefined);
  assert.equal(quote(old, at(5)).fee, 200);
  assert.equal(quote(old, at(12)).kind, "outside");
});

test("the fee is the band the buyer's road distance falls in", () => {
  assert.equal(quote(kisumu, at(4)).fee, 100);
  assert.equal(quote(kisumu, at(10)).fee, 100);
  assert.equal(quote(kisumu, at(18)).fee, 150);
  assert.equal(quote(kisumu, at(25)).fee, 150);
  assert.equal(quote(kisumu, at(26)).kind, "outside");
});

test("a place nearer than one served is never charged more or refused", () => {
  const maseno = quote(kisumu, at(20));
  const chulaimbo = quote(kisumu, at(18));
  assert.equal(maseno.kind, "delivers");
  assert.equal(chulaimbo.kind, "delivers");
  assert.ok(chulaimbo.fee <= maseno.fee);
});

test("far away buyers get pick up only: another country, another continent, across a border", () => {
  const nairobi = { lat: -1.286, lng: 36.817, delivery: { offers: true, bands: [{ upToKm: 30, fee: 200 }] } };
  assert.equal(quote(nairobi, { lat: 19.076, lng: 72.877 }).kind, "outside");
  const doha = { lat: 25.285, lng: 51.531, delivery: { offers: true, bands: [{ upToKm: 30, fee: 200 }] } };
  assert.equal(quote(doha, { lat: -23.55, lng: -46.633 }).kind, "outside");
  const arusha = { lat: -3.3869, lng: 36.683, delivery: { offers: true, bands: [{ upToKm: 60, fee: 300 }, { upToKm: 150, fee: 600 }] } };
  const namanga = { lat: -2.5446, lng: 36.7894 };
  const q = quote(arusha, namanga);
  assert.equal(q.kind, "delivers");
  assert.equal(q.fee, 600);
});

test("no location: the line says so and carries no fee", () => {
  for (const buyer of [null, undefined, {}, { lat: "x", lng: 1 }]) {
    const q = quote(kisumu, buyer);
    assert.equal(q.kind, "unknown");
    assert.equal(q.fee, null);
  }
});

test("a shop that does not deliver is pick up only", () => {
  assert.equal(quote({ lat: 0, lng: 35, delivery: { offers: false } }, at(1)).kind, "pickup");
});

test("the minimum order is a reason, never a block", () => {
  assert.equal(quote(kisumu, at(5), 300).short, 200);
  assert.equal(quote(kisumu, at(5), 300).kind, "delivers");
  assert.equal(quote(kisumu, at(5), 500).short, 0);
  assert.equal(quote(kisumu, at(5), null).short, 0);
  assert.equal(quote(shop([{ upToKm: 10, fee: 100 }], { minOrder: null }), at(5), 1).short, 0);
});

test("an item with its own fee keeps the shop's limit and minimum", () => {
  const info = itemDeliveryInfo({ mode: "custom", fee: 50 }, deliveryInfo(kisumu));
  const near = deliveryQuote(info, deliveryReach(kisumu, at(18)), 1000);
  assert.deepEqual([near.kind, near.fee], ["delivers", 50]);
  assert.equal(deliveryQuote(info, deliveryReach(kisumu, at(40)), 1000).kind, "outside");
  assert.equal(deliveryQuote(itemDeliveryInfo({ mode: "none" }, deliveryInfo(kisumu)), deliveryReach(kisumu, at(1))).kind, "pickup");
});

test("what a seller may save", () => {
  assert.deepEqual(checkDeliveryBands([{ upToKm: "10", fee: "100" }, { upToKm: 25, fee: 150 }]).value, [{ upToKm: 10, fee: 100 }, { upToKm: 25, fee: 150 }]);
  assert.deepEqual(checkDeliveryBands([]).value, []);
  assert.deepEqual(checkDeliveryBands(null).value, []);
  assert.equal(checkDeliveryBands([{ upToKm: 10, fee: 100 }, { upToKm: 10, fee: 150 }]).errors.bands, "bands_not_ascending");
  assert.equal(checkDeliveryBands([{ upToKm: 10, fee: 100 }, { upToKm: 5, fee: 150 }]).errors.bands, "bands_not_ascending");
  assert.equal(checkDeliveryBands([{ upToKm: 0, fee: 1 }]).errors.bands, "invalid_radius");
  assert.equal(checkDeliveryBands([{ upToKm: 501, fee: 1 }]).errors.bands, "invalid_radius");
  assert.equal(checkDeliveryBands([{ upToKm: 5, fee: -1 }]).errors.bands, "invalid_fee");
  assert.equal(checkDeliveryBands([{ upToKm: 5, fee: "" }]).errors.bands, "invalid_fee");
  assert.equal(checkDeliveryBands("x").errors.bands, "invalid_bands");
  assert.equal(checkDeliveryBands(Array.from({ length: 7 }, (_, i) => ({ upToKm: i + 1, fee: 1 }))).errors.bands, "invalid_bands");
});
