import { test } from "node:test";
import assert from "node:assert/strict";
import { getAllProducts, getItemDetail } from "./index.js";

test("the demo has a tiered item: cards carry the lowest tier price, the detail carries the tiers", async () => {
  const all = await getAllProducts({});
  const card = (all.items ?? all).find((i) => i.name === "Pishori rice 2kg");
  assert.deepEqual(card.tierFrom, { price: 380, minQty: 10 });
  const detail = await getItemDetail(card.id);
  assert.equal(detail.priceTierMode, "whole");
  assert.equal(detail.priceTiers.length, 3);
  const plain = (all.items ?? all).find((i) => i.name === "Kabras white sugar 1kg");
  assert.equal(plain.tierFrom, undefined);
});
