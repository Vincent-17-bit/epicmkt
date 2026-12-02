import { describe, it, expect } from "vitest";
import { phone, sofa, shoes } from "@epicmkt/shared/options/fixtures";
import { defaultOptionFor } from "./defaultOption.js";

const detail = (fx, extra = {}) => ({ ...fx.item, options: fx.options, optionVariants: fx.optionVariants, defaultVariantId: fx.defaultVariantId ?? null, ...extra });

describe("defaultOptionFor: the normal one an unchosen item is saved as", () => {
  it("is the seller's default when there is one", () => {
    const pick = defaultOptionFor(detail(sofa()));
    expect(pick).toEqual({ optionParam: "velvet.2-seater", optionLabel: expect.any(String), unit: 55000 });
  });

  it("is the cheapest one in stock when the seller set no default, and its price is what is stored", () => {
    const pick = defaultOptionFor(detail(phone()));
    expect(pick.optionParam).toBe("grey.128");
    expect(pick.unit).toBe(21000);
    expect(pick.optionLabel).toMatch(/grey/i);
  });

  it("skips a default that is sold out for the cheapest one in stock", () => {
    const fx = sofa();
    const soldOut = fx.optionVariants.find((v) => v.choice.fabric === "velvet" && v.choice.size === "3-seater");
    const pick = defaultOptionFor(detail(fx, { defaultVariantId: soldOut.id }));
    expect(pick.optionParam).toBe("linen.2-seater");
    expect(pick.unit).toBe(48000);
  });

  it("uses the sale price when a variant has one", () => {
    const fx = phone();
    fx.optionVariants = fx.optionVariants.map((v) => (v.choice.color === "black" && v.choice.storage === "128" ? { ...v, salePrice: 18000 } : v));
    const pick = defaultOptionFor(detail(fx));
    expect(pick.optionParam).toBe("black.128");
    expect(pick.unit).toBe(18000);
  });

  it("is null when nothing is on sale, so the item is saved without an option as before", () => {
    const fx = phone();
    fx.optionVariants = fx.optionVariants.map((v) => ({ ...v, status: "out_of_stock" }));
    expect(defaultOptionFor(detail(fx))).toBeNull();
  });

  it("is null for an item with no options, or with no details at all", () => {
    expect(defaultOptionFor({ id: "x", name: "Plain" })).toBeNull();
    expect(defaultOptionFor({ id: "x", options: [], optionVariants: [] })).toBeNull();
    expect(defaultOptionFor(null)).toBeNull();
    expect(defaultOptionFor(undefined)).toBeNull();
  });

  it("writes the param the item page's ?v= link uses, one value per option type in order", () => {
    const pick = defaultOptionFor(detail(shoes()));
    expect(pick.optionParam.split(".")).toHaveLength(2);
  });
});
