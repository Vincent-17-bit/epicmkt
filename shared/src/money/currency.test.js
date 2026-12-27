import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatIn, formatKes } from "../utils.js";
import { inCurrency, convertAmount, moneyIn, otherCurrencyNote, DEFAULT_KES_PER_USD, fromKes, getDisplayCurrency, resetCurrencyForTests, setDisplayCurrency, setKesPerUsd, subscribeCurrency, toKes } from "./currency.js";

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


it("the readout shows the other currency", () => {
  assert.equal(otherCurrencyNote("1290", "KES", 129), "≈ USD 10.00");
  assert.equal(otherCurrencyNote("50.40", "KES", 129), "≈ USD 0.39");
  assert.equal(otherCurrencyNote("10", "USD", 129), "≈ KES 1,290");
  assert.equal(otherCurrencyNote("10.50", "USD", 129), "≈ KES 1,354.50");
  assert.equal(otherCurrencyNote("", "KES", 129), "");
  assert.equal(otherCurrencyNote("0", "KES", 129), "");
  assert.equal(moneyIn(1290, "KES"), "KES 1,290");
});

import { inKes, scalePrices, setStoredCurrency, getStoredCurrency } from "./currency.js";

describe("shop currency", () => {
  it("converts a USD shop's amounts to shillings to the cent and leaves KES alone", () => {
    assert.equal(inKes(10, "USD", 129.35), 1293.5);
    assert.equal(inKes("12.34", "USD", 129), 1591.86);
    assert.equal(inKes(50.4, "KES", 129), 50.4);
    assert.equal(inKes(null, "USD", 129), null);
    assert.equal(inKes("", "USD", 129), "");
  });
  it("scales only the named fields, and only for a USD shop", () => {
    const row = { price: 10, sale_price: 8, unit: "kg", id: 5 };
    assert.deepEqual(scalePrices(row, ["price", "sale_price", "missing"], "USD", 100), { price: 1000, sale_price: 800, unit: "kg", id: 5 });
    assert.equal(scalePrices(row, ["price"], "KES", 100), row);
  });
  it("shows seller amounts as stored when the stored currency is the display currency", () => {
    setStoredCurrency("USD");
    setDisplayCurrency("USD");
    assert.equal(getStoredCurrency(), "USD");
    assert.equal(formatKes(10.5), "USD 10.50");
    setDisplayCurrency("KES");
    assert.equal(formatKes(10), "KES 1,290");
  });
});

describe("convertAmount and formatIn", () => {
  it("moves an amount between currencies at the rate and leaves the same currency alone", () => {
    assert.equal(convertAmount(1290, "KES", "USD", 129), 10);
    assert.equal(convertAmount(10, "USD", "KES", 129), 1290);
    assert.equal(convertAmount(500, "KES", "KES", 129), 500);
    assert.equal(convertAmount("12.5", "USD", "USD", 129), 12.5);
    assert.ok(Number.isNaN(convertAmount("abc", "KES", "USD", 129)));
    assert.equal(convertAmount(100, "EUR", "USD", 129), 100);
  });

  it("formatIn writes an amount already in a currency; dollars keep cents", () => {
    assert.equal(formatIn(1500, "KES"), "KES 1,500");
    assert.equal(formatIn(12.5, "USD"), "USD 12.50");
    assert.equal(formatIn(10, "USD"), "USD 10");
    assert.equal(formatIn(1299.999, "KES", { decimals: 0 }), "KES 1,300");
    assert.equal(formatIn(null, "USD"), "");
    assert.equal(formatIn(null, "USD", { empty: "–" }), "–");
    assert.equal(formatIn("abc", "KES"), "–");
  });
});

describe("inCurrency", () => {
  it("shows amounts as plain shillings inside, and restores the reader's choice after, even on a throw", () => {
    setDisplayCurrency("USD");
    assert.equal(formatKes(12900), "USD 100");
    assert.equal(inCurrency("KES", () => formatKes(12900)), "KES 12,900");
    assert.equal(formatKes(12900), "USD 100");
    assert.throws(() => inCurrency("KES", () => { throw new Error("x"); }));
    assert.equal(getDisplayCurrency(), "USD");
  });
});
