import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetCurrencyForTests, getKesPerUsd } from "@epicmkt/shared";
import { getEntryCurrency, refreshRate, setEntryCurrency } from "./priceEntry.js";

beforeEach(() => {
  localStorage.clear();
  resetCurrencyForTests();
  setEntryCurrency("KES");
});

describe("price entry currency", () => {
  it("is KES or USD, remembered, and refuses anything else", () => {
    setEntryCurrency("USD");
    expect(getEntryCurrency()).toBe("USD");
    expect(localStorage.getItem("epicmkt.seller.priceCurrency")).toBe("USD");
    setEntryCurrency("EUR");
    expect(getEntryCurrency()).toBe("USD");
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
