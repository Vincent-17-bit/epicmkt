import { test } from "node:test";
import assert from "node:assert/strict";
import { deliveryInfo } from "./delivery.js";

test("only an explicit yes delivers", () => {
  for (const yes of [true, 1, "true", "YES", " 1 "]) assert.deepEqual(deliveryInfo({ delivery: { offers: yes } }), { offers: true });
  for (const no of [false, 0, null, undefined, "", "maybe", "no", {}, []]) assert.deepEqual(deliveryInfo({ delivery: { offers: no } }), { offers: false });
  assert.deepEqual(deliveryInfo(null), { offers: false });
  assert.deepEqual(deliveryInfo(undefined), { offers: false });
  assert.deepEqual(deliveryInfo("shop"), { offers: false });
});

test("the database column and the older names read the same", () => {
  assert.deepEqual(deliveryInfo({ delivers: true }), { offers: true });
  assert.deepEqual(deliveryInfo({ offersDelivery: "yes" }), { offers: true });
  assert.deepEqual(deliveryInfo({ delivers: false }), { offers: false });
});

test("the answer holds no cost, distance or area, whatever the business carries", () => {
  const info = deliveryInfo({ delivery: { offers: true, fee: 150, radiusKm: 5, bands: [{ upToKm: 10, fee: 100 }], minOrder: 500, notes: "x", area: "y" }, delivery_fee: 1 });
  assert.deepEqual(info, { offers: true });
});
