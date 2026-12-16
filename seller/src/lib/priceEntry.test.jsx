import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetCurrencyForTests, getKesPerUsd, getStoredCurrency, getDisplayCurrency, formatKes } from "@epicmkt/shared";
import { applyShopCurrency, getShopCurrency, refreshRate } from "./priceEntry.js";

beforeEach(() => {
  localStorage.clear();
  resetCurrencyForTests();
  applyShopCurrency("KES");
});

describe("shop currency", () => {
  it("is KES or USD, makes amounts read as stored, and refuses anything else", () => {
    applyShopCurrency("USD");
    expect(getShopCurrency()).toBe("USD");
    expect(getStoredCurrency()).toBe("USD");
    expect(getDisplayCurrency()).toBe("USD");
    expect(formatKes(12.5)).toBe("USD 12.50");
    applyShopCurrency("EUR");
    expect(getShopCurrency()).toBe("USD");
    applyShopCurrency("KES");
    expect(formatKes(50.4, { decimals: 2 })).toBe("KES 50.40");
  });

  it("takes today's rate and keeps the old one when the lookup fails", async () => {
    const ok = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ kesPerUsd: 130.5 }) });
    expect(await refreshRate({ fetcher: ok, now: 1_000 })).toBe(130.5);
    expect(getKesPerUsd()).toBe(130.5);
    localStorage.clear();
    const bad = vi.fn().mockResolvedValue({ ok: false });
    expect(await refreshRate({ fetcher: bad, now: 2_000 })).toBeNull();
    expect(getKesPerUsd()).toBe(130.5);
  });
});

describe("the currency prices are read in", () => {
  it("follows the shop until a choice is made, converts for display only, and keeps the shop's currency", async () => {
    const { getViewCurrency, setViewCurrency, isConvertedView } = await import("./priceEntry.js");
    applyShopCurrency("KES");
    expect(getViewCurrency()).toBe("KES");
    expect(isConvertedView()).toBe(false);
    setViewCurrency("USD");
    expect(getViewCurrency()).toBe("USD");
    expect(isConvertedView()).toBe(true);
    expect(getShopCurrency()).toBe("KES");
    expect(getStoredCurrency()).toBe("KES");
    expect(formatKes(12900)).toBe("USD 100");
    setViewCurrency(null);
    expect(formatKes(12900)).toBe("KES 12,900");
  });

  it("converts a dollar shop's prices into shillings, and keeps the choice across a reload", async () => {
    const { getViewCurrency, setViewCurrency } = await import("./priceEntry.js");
    applyShopCurrency("USD");
    expect(formatKes(10)).toBe("USD 10");
    setViewCurrency("KES");
    expect(formatKes(10)).toBe("KES 1,290");
    expect(localStorage.getItem("epicmkt.seller.viewCurrency")).toBe("KES");
    expect(getViewCurrency()).toBe("KES");
    applyShopCurrency("USD");
    expect(formatKes(10)).toBe("KES 1,290");
  });

  it("ignores anything but KES or USD", async () => {
    const { getViewCurrency, setViewCurrency } = await import("./priceEntry.js");
    applyShopCurrency("KES");
    setViewCurrency("USD");
    setViewCurrency("EUR");
    expect(getViewCurrency()).toBe("KES");
  });
});
