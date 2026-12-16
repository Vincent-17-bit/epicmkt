import { afterEach, describe, expect, it } from "vitest";
import { resetCurrencyForTests, setDisplayCurrency, setKesPerUsd } from "@epicmkt/shared";
import { cleanAmount, enteredKes, rangeLabel, shownAmount } from "./priceFormat.js";

afterEach(() => resetCurrencyForTests());

describe("price filter units", () => {
  it("shows and takes shillings as they are", () => {
    expect(shownAmount("1290", "KES")).toBe("1290");
    expect(enteredKes("1290", "KES")).toBe("1290");
    expect(cleanAmount("12a9.5", "KES")).toBe("1295");
  });
  it("shows dollars with cents and takes dollars back as shillings", () => {
    setKesPerUsd(129);
    expect(shownAmount("1290", "USD")).toBe("10");
    expect(shownAmount("1000", "USD")).toBe("7.75");
    expect(enteredKes("10", "USD")).toBe("1290");
    expect(enteredKes("7.75", "USD")).toBe("999.75");
    expect(cleanAmount("7.759", "USD")).toBe("7.75");
    expect(cleanAmount("1.2.3", "USD")).toBe("1.23");
  });
  it("keeps empty as empty", () => {
    expect(shownAmount("", "USD")).toBe("");
    expect(enteredKes("", "USD")).toBe("");
  });
  it("words a window in the display currency", () => {
    setKesPerUsd(100);
    expect(rangeLabel("", "499")).toBe("Under KES 499");
    setDisplayCurrency("USD");
    expect(rangeLabel("500", "1000")).toBe("USD 5 to USD 10");
    expect(rangeLabel("5000", "")).toBe("USD 50 and up");
  });
});
