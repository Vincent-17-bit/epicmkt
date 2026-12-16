import { beforeEach, describe, expect, it } from "vitest";
import { resetCurrencyForTests, formatKes } from "@epicmkt/shared";
import { billingBanners } from "@epicmkt/shared/billing";
import { formatPrice, inKes } from "./billingMoney.js";
import { applyShopCurrency, setViewCurrency } from "./priceEntry.js";

beforeEach(() => {
  localStorage.clear();
  resetCurrencyForTests();
  setViewCurrency(null);
});

describe("plan fees and payments", () => {
  it("stay in shillings for a dollar shop and when the seller reads prices in dollars", () => {
    applyShopCurrency("USD");
    expect(formatKes(5000)).toBe("USD 5,000");
    expect(formatPrice(5000)).toBe("KES 5,000");
    setViewCurrency("USD");
    applyShopCurrency("KES");
    expect(formatKes(12900)).toBe("USD 100");
    expect(formatPrice(12900)).toBe("KES 12,900");
    expect(formatPrice(0)).toBe("Free");
    expect(formatPrice(NaN)).toBe("");
  });

  it("builds shared billing text in shillings, then restores the reader's currency", () => {
    applyShopCurrency("KES");
    setViewCurrency("USD");
    expect(inKes(() => formatKes(12900))).toBe("KES 12,900");
    expect(() => inKes(() => billingBanners({ status: "active" }, new Date("2026-12-16T00:00:00Z")))).not.toThrow();
    expect(formatKes(12900)).toBe("USD 100");
  });
});
