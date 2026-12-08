import test from "node:test";
import assert from "node:assert/strict";
import { PRODUCT_TYPE_REQUIRED, emptyItemForm, needsProductType, validateItemForm } from "./itemForm.js";
import { resolveImportTypes } from "./importer.js";
import { OTHER_TYPE_ID } from "../productType/other.js";

const good = { ...emptyItemForm(), name: "Bread 400g", price: "60" };
const TYPES = [
  { id: "bread", name: "Bread", categoryIds: ["bakery"] },
  { id: "phone", name: "Phones (smartphone, feature phone)", categoryIds: ["phones-accessories"] },
  { id: "dress-shirt", name: "Dress shirt", categoryIds: [] },
  { id: "clothing", name: "Clothing (dress, top, skirt, trousers, shirt)", categoryIds: [] },
  { id: "laundry-by-item", name: "Laundry by item (shirt, trousers, dress, suit)", categoryIds: [] },
  { id: OTHER_TYPE_ID, name: "Other", categoryIds: [] }
];

// ---- the item form ----------------------------------------------------------------------------------------------------------
test("a draft saves without a product type", () => {
  assert.equal(validateItemForm(good).ok, true);
  assert.equal(validateItemForm(good, { live: false }).ok, true);
});

test("an item that is going live, or is live, cannot be saved without a product type", () => {
  const r = validateItemForm(good, { live: true });
  assert.equal(r.ok, false);
  assert.equal(r.errors.productTypeId, PRODUCT_TYPE_REQUIRED);
  for (const blank of [undefined, null, "", "   "]) assert.equal(validateItemForm({ ...good, productTypeId: blank }, { live: true }).errors.productTypeId, PRODUCT_TYPE_REQUIRED);
});

test("a chosen type, including Other, lets it go live", () => {
  assert.equal(validateItemForm({ ...good, productTypeId: "bread" }, { live: true }).ok, true);
  assert.equal(validateItemForm({ ...good, productTypeId: OTHER_TYPE_ID }, { live: true }).ok, true);
});

test("the type error comes with the other errors, so the seller sees everything at once", () => {
  const r = validateItemForm({ ...good, name: "", price: "" }, { live: true });
  assert.ok(r.errors.name && r.errors.price && r.errors.productTypeId);
});

test("needsProductType reads the same rule for the editor's checklist", () => {
  assert.equal(needsProductType(good), true);
  assert.equal(needsProductType({ ...good, productTypeId: "bread" }), false);
  assert.equal(needsProductType({ ...good, productTypeId: OTHER_TYPE_ID }), false);
});

// ---- the importer -----------------------------------------------------------------------------------------------------------
const row = (n, name, extra = {}) => ({ row: n, value: { name, ...extra } });

test("a row that names a known type keeps it, a name that clearly maps to one type gets it, the rest need a type", () => {
  const out = resolveImportTypes([
    row(2, "Bread 400g"),
    row(3, "Mystery thing"),
    row(4, "Anything", { product_type_id: "phone" }),
    row(5, "Anything else", { product_type_id: "no-such-type" })
  ], TYPES);
  assert.deepEqual(out.typed.map((r) => [r.row, r.value.product_type_id, r.source]), [[2, "bread", "suggested"], [4, "phone", "column"]]);
  assert.deepEqual(out.needsType.map((r) => r.row), [3, 5]);
  assert.equal(out.needsType[1].reason, "unknown_type");
  assert.equal(out.needsType[0].reason, "no_match");
});

test("the template type the seller picked in the dialog applies to every row that has none of its own", () => {
  const out = resolveImportTypes([row(2, "Mystery thing"), row(3, "Bread 400g", { product_type_id: "bread" })], TYPES, { templateTypeId: "phone" });
  assert.deepEqual(out.typed.map((r) => [r.row, r.value.product_type_id, r.source]), [[2, "phone", "template"], [3, "bread", "column"]]);
  assert.equal(out.needsType.length, 0);
});

test("Other is never guessed: a row that only fits Other needs a type; a seller can still name it", () => {
  const out = resolveImportTypes([row(2, "Mystery thing"), row(3, "Mystery thing", { product_type_id: OTHER_TYPE_ID })], TYPES);
  assert.deepEqual(out.needsType.map((r) => r.row), [2]);
  assert.deepEqual(out.typed.map((r) => r.row), [3]);
});

test("an ambiguous name (a shirt could be clothing or laundry) is listed with its candidates, not guessed", () => {
  const out = resolveImportTypes([row(2, "Shirt")], TYPES);
  assert.equal(out.typed.length, 0);
  assert.equal(out.needsType[0].reason, "several_match");
  assert.ok(out.needsType[0].candidates.length >= 2);
});

test("with suggest: false a clear guess is offered, never applied", () => {
  const out = resolveImportTypes([row(2, "Bread 400g"), row(3, "Anything", { product_type_id: "phone" })], TYPES, { suggest: false });
  assert.deepEqual(out.typed.map((r) => r.row), [3]);
  assert.deepEqual(out.needsType.map((r) => [r.row, r.reason, r.candidates[0]]), [[2, "not_applied", "bread"]]);
});

test("nothing imported is live: typed or not, every row is a draft, so the needs-type list is a to-do, not a refusal", () => {
  const out = resolveImportTypes([row(2, "Bread 400g"), row(3, "Mystery thing")], TYPES);
  assert.ok([...out.typed, ...out.needsType].every((r) => r.live === false));
});
