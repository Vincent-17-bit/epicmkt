import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetCurrencyForTests, setKesPerUsd } from "@epicmkt/shared";
import { anyUsdShop, customSizeInKes, deepInKes, flashRowInKes, isUsdShop, offerInKes, rowInKes, setUsdShopsForTests } from "./shopCurrency.js";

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

  it("converts a USD shop's own option list on the item row", () => {
    const row = { business_id: "usd-shop", price: 5, variants: [{ name: "Large", price: 6 }] };
    expect(rowInKes(row).variants).toEqual([{ name: "Large", price: 600 }]);
  });

  it("converts flash sale prices and money discounts, not percentages", () => {
    const base = { business_id: "usd-shop", regular_price: 10, sale_price: 8, variant_overrides: [{ variantId: "v", salePrice: 7 }] };
    expect(flashRowInKes({ ...base, discount_type: "amount_off", discount_value: 2 })).toMatchObject({ regular_price: 1000, sale_price: 800, discount_value: 200, variant_overrides: [{ variantId: "v", salePrice: 700 }] });
    expect(flashRowInKes({ ...base, discount_type: "percent", discount_value: 20 }).discount_value).toBe(20);
    expect(flashRowInKes({ ...base, discount_type: "sale_price", discount_value: 8 }).discount_value).toBe(800);
    const kes = { business_id: "kes-shop", regular_price: 10, sale_price: 8, discount_type: "amount_off", discount_value: 2 };
    expect(flashRowInKes(kes)).toBe(kes);
  });

  it("converts offer amounts, multi-buy and bundle prices and the minimum spend, not quantities or percentages", () => {
    const o = (kind, config, conditions = {}) => offerInKes({ businessId: "usd-shop", kind, config, conditions });
    expect(o("amount_off", { amount: 2 }, { minSpend: 20 })).toMatchObject({ config: { amount: 200 }, conditions: { minSpend: 2000 } });
    expect(o("multi_buy", { qty: 3, price: 5 }).config).toEqual({ qty: 3, price: 500 });
    expect(o("bundle", { rewardType: "bundle_price", rewardValue: 9 }).config.rewardValue).toBe(900);
    expect(o("bundle", { rewardType: "percent_off", rewardValue: 15 }).config.rewardValue).toBe(15);
    const kes = { businessId: "kes-shop", kind: "amount_off", config: { amount: 2 }, conditions: {} };
    expect(offerInKes(kes)).toBe(kes);
  });

  it("converts the custom-size base and per-unit prices, not the size where the extra starts", () => {
    const cs = { enabled: true, price: { mode: "per-extra", base: 30, perUnit: 0.5, field: "bust", over: 100 } };
    expect(customSizeInKes(cs).price).toEqual({ mode: "per-extra", base: 3000, perUnit: 50, field: "bust", over: 100 });
  });
});

describe("the set of USD shops is remembered on the device", () => {
  it("answers at once from a saved set under an hour old and refreshes in the background", async () => {
    localStorage.setItem("epic-usd-shops", JSON.stringify({ ids: ["a"], at: Date.now() - 20 * 60 * 1000 }));
    vi.resetModules();
    const select = vi.fn(() => ({ eq: () => ({ limit: () => Promise.resolve({ data: [{ id: "b" }], error: null }) }) }));
    vi.doMock("./applications/lazySupabase.js", () => ({ supabase: { from: () => ({ select }) } }));
    const mod = await import("./shopCurrency.js");
    expect(mod.isUsdShop("a")).toBe(true);
    await mod.usdReady();
    expect(select).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 0));
    expect(mod.isUsdShop("b")).toBe(true);
    expect(JSON.parse(localStorage.getItem("epic-usd-shops")).ids).toEqual(["b"]);
    vi.doUnmock("./applications/lazySupabase.js");
  });
  it("ignores a saved set older than an hour and waits for the read", async () => {
    localStorage.setItem("epic-usd-shops", JSON.stringify({ ids: ["a"], at: Date.now() - 2 * 60 * 60 * 1000 }));
    vi.resetModules();
    let release;
    const gate = new Promise((r) => (release = r));
    vi.doMock("./applications/lazySupabase.js", () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ limit: () => gate }) }) }) } }));
    const mod = await import("./shopCurrency.js");
    expect(mod.isUsdShop("a")).toBe(false);
    let done = false;
    const wait = mod.usdReady().then(() => (done = true));
    await new Promise((r) => setTimeout(r, 0));
    expect(done).toBe(false);
    release({ data: [], error: null });
    await wait;
    expect(done).toBe(true);
    vi.doUnmock("./applications/lazySupabase.js");
  });
});
