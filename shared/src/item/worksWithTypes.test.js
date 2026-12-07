import test from "node:test";
import assert from "node:assert/strict";
import { isKnownType, kindOfType } from "../productType/registry.js";
import { WORKS_WITH_TYPES, worksWithPartners } from "./worksWithTypes.js";

test("every switched-on type is a real product type for goods", () => {
  for (const id of Object.keys(WORKS_WITH_TYPES)) {
    assert.ok(isKnownType(id), `${id} is not a product type`);
    assert.equal(kindOfType(id), "good", id);
  }
});

test("suggestions stay within the database limits", () => {
  for (const [id, list] of Object.entries(WORKS_WITH_TYPES)) {
    assert.ok(list.length >= 1 && list.length <= 12, id);
    assert.equal(new Set(list.map((x) => x.toLowerCase())).size, list.length, id);
    for (const p of list) assert.ok(p.length >= 1 && p.length <= 40, `${id}: ${p}`);
  }
});

test("lookups", () => {
  assert.ok(worksWithPartners("led-strip").includes("Alexa device"));
  assert.equal(worksWithPartners("bread"), null);
});
