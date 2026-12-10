import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatKes } from "./utils.js";
import { DEFAULT_KES_PER_USD, fromKes, getDisplayCurrency, resetCurrencyForTests, setDisplayCurrency, setKesPerUsd, subscribeCurrency, toKes } from "./currency.js";

afterEach(resetCurrencyForTests);

describe("display currency", () => {
  it("starts in shillings and formats exactly as before", () => {
    assert.equal(getDisplayCurrency(), "KES");
    assert.equal(formatKes(1299.999), "KES 1,300");
    assert.equal(formatKes(12.5), "KES 12.50");
    assert.equal(formatKes(null), "KES 0");
    assert.equal(formatKes("abc"), "–");
  });

  it("shows prices in dollars with cents once the buyer switches", () => {
    setKesPerUsd(100);
    setDisplayCurrency("USD");
    assert.equal(formatKes(1250), "USD 12.50");
    assert.equal(formatKes(1000), "USD 10");
    assert.equal(formatKes(null), "USD 0");
    assert.equal(formatKes(1234, { decimals: 0 }), "USD 12.34");
  });

  it("converts both ways and round-trips", () => {
    setKesPerUsd(125);
    assert.equal(fromKes(1250, "USD"), 10);
    assert.equal(toKes(10, "USD"), 1250);
    assert.equal(fromKes(1250, "KES"), 1250);
    assert.equal(toKes(toKes(7, "USD") && fromKes(toKes(7, "USD"), "USD"), "USD"), toKes(7, "USD"));
  });

  it("ignores an unknown currency and a bad rate", () => {
    setDisplayCurrency("EUR");
    assert.equal(getDisplayCurrency(), "KES");
    setKesPerUsd(0);
    setKesPerUsd("abc");
    setKesPerUsd(-3);
    setDisplayCurrency("USD");
    assert.equal(fromKes(DEFAULT_KES_PER_USD, "USD"), 1);
  });

  it("tells listeners only when something changed", () => {
    let calls = 0;
    const stop = subscribeCurrency(() => (calls += 1));
    setDisplayCurrency("KES");
    setDisplayCurrency("USD");
    setKesPerUsd(DEFAULT_KES_PER_USD);
    setKesPerUsd(130);
    stop();
    setDisplayCurrency("KES");
    assert.equal(calls, 2);
  });
});
