import { test } from "node:test";
import assert from "node:assert/strict";
import { MEASURE_UNITS, PRICE_RULES, checkMeasureSettings, measureMeaning, resolveMeasure, checkItemMeasure, typeMeasure } from "./measureSettings.js";

const ok = { quantityMode: "measure", unit: "kg", min: 0.5, step: 0.5, priceRule: "per-visit" };

test("a complete measured setting passes", () => {
  assert.deepEqual(checkMeasureSettings(ok), []);
  for (const unit of MEASURE_UNITS) assert.deepEqual(checkMeasureSettings({ ...ok, unit }), []);
  for (const priceRule of PRICE_RULES) assert.deepEqual(checkMeasureSettings({ ...ok, priceRule }), []);
});

test("each broken field is reported", () => {
  assert.equal(checkMeasureSettings({ ...ok, unit: "" }).length, 1);
  assert.equal(checkMeasureSettings({ ...ok, unit: "bucket" }).length, 1);
  assert.equal(checkMeasureSettings({ ...ok, min: 0 }).length, 1);
  assert.equal(checkMeasureSettings({ ...ok, step: -1 }).length, 1);
  assert.equal(checkMeasureSettings({ ...ok, min: "2" }).length, 1);
  assert.equal(checkMeasureSettings({ ...ok, min: 1, step: 2 }).length, 1);
  assert.equal(checkMeasureSettings({ ...ok, min: 1, step: 0.4 }).length, 1);
  assert.equal(checkMeasureSettings({ ...ok, priceRule: "per-moon" }).length, 1);
});

test("measure fields are ignored for other modes, the price rule is not", () => {
  assert.deepEqual(checkMeasureSettings({ quantityMode: "units", unit: "bucket", min: 0 }), []);
  assert.equal(checkMeasureSettings({ quantityMode: "none", priceRule: "per-moon" }).length, 1);
});

test("the meaning is written the way buyers see it", () => {
  assert.equal(measureMeaning(ok), "Buyers pick 0.5 kg at a time, from 0.5 kg.");
  assert.equal(measureMeaning({ unit: "night", min: 2, step: 1 }), "Buyers pick 1 night at a time, from 2 nights.");
  assert.equal(measureMeaning({ unit: "", min: 1, step: 1 }), "");
});

const beans = { unit: "kg", min: 0.5, step: 0.5 };

test("typeMeasure reads the type extras", () => {
  assert.deepEqual(typeMeasure({ measureUnit: "kg", measureMin: 0.5, measureStep: 0.5 }), beans);
  assert.deepEqual(typeMeasure({ measureUnit: "L", measureStep: 5 }), { unit: "L", min: 5, step: 5 });
  assert.equal(typeMeasure({}), null);
  assert.equal(typeMeasure(null), null);
});

test("resolveMeasure takes item, then type, then default", () => {
  assert.deepEqual(resolveMeasure({ item: { measureMin: 1, measureStep: 1 }, type: beans }), { unit: "kg", min: 1, step: 1, own: true });
  assert.deepEqual(resolveMeasure({ item: {}, type: beans }), { unit: "kg", min: 0.5, step: 0.5, own: false });
  assert.deepEqual(resolveMeasure({ item: { measureMin: null, measureStep: null }, type: { unit: "L", min: 5, step: 5 } }), { unit: "L", min: 5, step: 5, own: false });
  assert.deepEqual(resolveMeasure({}), { unit: "kg", min: 0.25, step: 0.25, own: false });
});

test("a legacy free-text unit is kept and shown", () => {
  assert.equal(resolveMeasure({ item: { unit: "Kilo" }, type: beans }).unit, "Kilo");
  assert.equal(resolveMeasure({ item: { unit: "  " }, type: beans }).unit, "kg");
});

test("half an own pair never applies", () => {
  assert.deepEqual(resolveMeasure({ item: { measureMin: 2 }, type: beans }), { unit: "kg", min: 0.5, step: 0.5, own: false });
});

test("an item may narrow the type, never widen it", () => {
  assert.deepEqual(checkItemMeasure({ type: beans, min: 1, step: 1 }), []);
  assert.deepEqual(checkItemMeasure({ type: beans, min: 1.5, step: 0.5 }), []);
  assert.deepEqual(checkItemMeasure({ type: beans, min: null, step: null }), []);
  assert.equal(checkItemMeasure({ type: beans, min: 0.25, step: 0.25 }).length, 1);
  assert.equal(checkItemMeasure({ type: beans, min: 1, step: 0.75 }).length, 1);
  assert.equal(checkItemMeasure({ type: beans, min: 1.2, step: 0.5 }).length, 1);
  assert.equal(checkItemMeasure({ type: beans, min: 0.5, step: 1 }).length, 1);
  assert.equal(checkItemMeasure({ type: beans, min: 1, step: null }).length, 1);
  assert.equal(checkItemMeasure({ type: beans, min: 0, step: 0.5 }).length, 1);
});

test("an item of a type without a measure cannot set one", () => {
  assert.equal(checkItemMeasure({ type: {}, min: 1, step: 1 }).length, 1);
  assert.deepEqual(checkItemMeasure({ type: {}, min: null, step: null }), []);
});
