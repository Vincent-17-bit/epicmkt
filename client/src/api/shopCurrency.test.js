import { beforeEach, describe, expect, it } from "vitest";
import { resetCurrencyForTests, setKesPerUsd } from "@epicmkt/shared";
import { anyUsdShop, deepInKes, isUsdShop, rowInKes, setUsdShopsForTests } from "./shopCurrency.js";

beforeEach(() => {
  resetCurrencyForTests();
  setKesPerUsd(100);
  setUsdShopsForTests(["usd-shop"]);
});

describe("USD shops are read in shillings", () => {
  it("knows which shops price in USD", () => {
    expect(isUsdShop("usd-shop")).toBe(true);
    expect(isUsdShop("kes-shop")).toBe(false);
    setUsdShopsForTests([]);
    expect(anyUsdShop()).toBe(false);
  });

  it("converts a USD shop's row and leaves a KES shop's row as it is", () => {
    const row = { id: "i", business_id: "usd-shop", price: "12.5", price_min: 10, price_high: null, price_type: "from", name: "Tea" };
    expect(rowInKes(row)).toMatchObject({ price: 1250, price_min: 1000, price_high: null, price_type: "from", name: "Tea" });
    const kes = { id: "j", business_id: "kes-shop", price: 50.4 };
    expect(rowInKes(kes)).toBe(kes);
  });

  it("converts option, quantity-price and size payloads, money fields only", () => {
    const payload = {
      options: [{ id: "o1", label: "Size", values: [{ id: "v1", label: "Large" }] }],
      optionVariants: [{ id: "x", price: 2, salePrice: "1.5", stock: 7, unit: "box" }],
      priceTiers: [{ minQty: 10, maxQty: null, unitPrice: 0.5 }],
      price: { mode: "per-extra", base: 3, perUnit: 1, over: 4 }
    };
    expect(deepInKes(payload)).toEqual({
      options: payload.options,
      optionVariants: [{ id: "x", price: 200, salePrice: 150, stock: 7, unit: "box" }],
      priceTiers: [{ minQty: 10, maxQty: null, unitPrice: 50 }],
      price: { mode: "per-extra", base: 3, perUnit: 1, over: 4 }
    });
  });
});
