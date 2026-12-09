import { describe, expect, it } from "vitest";
import { PRODUCT_TYPE_REQUIRED, emptyItemForm, validateItemForm } from "@epicmkt/shared";
import { firstErrorTarget } from "./model.js";
import { STEPS } from "./steps/index.js";

const step = (id) => STEPS.find((s) => s.id === id);
const good = { ...emptyItemForm(), name: "Bread 400g", price: "60" };

describe("a live item needs a product type", () => {
  it("the error opens the Type step", () => {
    const { errors } = validateItemForm(good, { live: true });
    expect(errors.productTypeId).toBe(PRODUCT_TYPE_REQUIRED);
    expect(firstErrorTarget(errors)).toMatchObject({ key: "productTypeId", step: "type" });
  });

  it("the Type step is there for an item that has no type, so the seller can fix it (not only for items that came through the picker)", () => {
    expect(step("type").visibleWhen({ form: good })).toBe(true);
    expect(step("type").visibleWhen({ form: { ...good, productTypeId: "bread" } })).toBe(true);
  });

  it("the Type step is done only once a type is chosen, and lists its error", () => {
    expect(step("type").done({ form: good })).toBe(false);
    expect(step("type").done({ form: { ...good, productTypeId: null } })).toBe(false);
    expect(step("type").done({ form: { ...good, productTypeId: "other" } })).toBe(true);
    const errors = validateItemForm(good, { live: true }).errors;
    expect(step("type").issues({ form: good, errors }).map((i) => i.key)).toEqual(["productTypeId"]);
  });

  it("a draft is not nagged: no error without live", () => {
    expect(validateItemForm(good).ok).toBe(true);
  });
});
