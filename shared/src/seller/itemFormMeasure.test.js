import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyItemForm, formFromItem, validateItemForm } from "./itemForm.js";

const beans = { unit: "kg", min: 0.5, step: 0.5 };
const form = (over = {}) => ({ ...emptyItemForm(), name: "Beans", price: "800", ...over });

test("a measured type takes its unit from the type, whatever the form holds", () => {
  const r = validateItemForm(form({ unit: "Kilo" }), { measure: beans });
  assert.equal(r.ok, true);
  assert.equal(r.value.unit, "kg");
});

test("other types keep the typed unit and send no measure keys", () => {
  const r = validateItemForm(form({ unit: "per cut" }));
  assert.equal(r.value.unit, "per cut");
  assert.equal("measureMin" in r.value, false);
});

test("an own pair is parsed and checked against the type", () => {
  const r = validateItemForm(form({ measureMin: "1", measureStep: "0.5" }), { measure: beans });
  assert.deepEqual([r.value.measureMin, r.value.measureStep], [1, 0.5]);
  assert.ok(validateItemForm(form({ measureMin: "0.25", measureStep: "0.25" }), { measure: beans }).errors.measureStep);
  assert.ok(validateItemForm(form({ measureMin: "1", measureStep: "0.75" }), { measure: beans }).errors.measureMin);
  assert.ok(validateItemForm(form({ measureMin: "1" }), { measure: beans }).errors.measureStep);
  assert.ok(validateItemForm(form({ measureStep: "1" }), { measure: beans }).errors.measureMin);
  assert.ok(validateItemForm(form({ measureMin: "abc", measureStep: "1" }), { measure: beans }).errors.measureMin);
});

test("an own pair on a type with no measure is refused", () => {
  assert.ok(validateItemForm(form({ measureMin: "1", measureStep: "1" })).errors.measureMin);
});

test("clearing a stored pair sends nulls, an item that never had one sends nothing", () => {
  const had = formFromItem({ name: "Beans", priceType: "fixed", price: 800, availability: "available", measureMin: 1, measureStep: 0.5 });
  assert.deepEqual([had.measureMin, had.measureStep, had.measureHad], ["1", "0.5", true]);
  const cleared = validateItemForm({ ...had, measureMin: "", measureStep: "" }, { measure: beans });
  assert.deepEqual([cleared.value.measureMin, cleared.value.measureStep], [null, null]);
  const never = validateItemForm(form(), { measure: beans });
  assert.equal("measureMin" in never.value, false);
});
