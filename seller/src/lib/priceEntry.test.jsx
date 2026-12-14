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
