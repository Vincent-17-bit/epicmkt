import { test } from "node:test";
import assert from "node:assert/strict";
import { MEASURE_UNITS, PRICE_RULES, checkMeasureSettings, measureMeaning } from "./measureSettings.js";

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
