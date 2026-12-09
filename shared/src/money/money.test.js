import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  CURRENCIES, currencyOf, currencyForCountry, toMajor, toStored,
  readRates, ratesState, canConvert, crossRate, convertMajor, RATE_FRESH_MS, RATE_MAX_AGE_MS,
  estimate, roundUp, stepFor, MAX_ROUNDING,
  formatStored, formatMoney, formatNative, priceView, setMoneyDisplay, resetMoneyDisplay, resolveDisplayCurrency
} from "./index.js";

const NOW = Date.parse("2026-11-28T12:00:00Z");
const snap = (over = {}) => readRates({ base: "USD", rates: { USD: 1, KES: 129.2 }, fetchedAt: new Date(NOW - 3600e3).toISOString(), source: "test", ...over });

beforeEach(() => resetMoneyDisplay());

test("storage units: KES whole shillings, USD cents, and back", () => {
  assert.equal(toStored("49.99", "USD"), 4999);
  assert.equal(toStored(1500, "KES"), 1500);
  assert.equal(toStored("1.005", "USD"), 101); // what a person typing 1.005 means, not float noise (100)
  assert.equal(toMajor(4999, "USD"), 49.99);
  assert.equal(toStored("", "USD"), null);
  assert.equal(toStored("-1", "USD"), null);
  assert.equal(toStored("abc", "KES"), null);
});

test("unknown or missing currency is the default, never an error", () => {
  assert.equal(currencyOf("usd"), "USD");
  assert.equal(currencyOf("EUR"), "KES");
  assert.equal(currencyOf(undefined), "KES");
  assert.equal(CURRENCIES.USD.scale, 100);
});

test("formatting: code first, KES whole, USD with cents", () => {
  assert.equal(formatStored(1500, "KES"), "KES 1,500");
  assert.equal(formatStored(4999, "USD"), "$49.99");
  assert.equal(formatStored(5000, "USD"), "$50.00");
  assert.equal(formatStored(129900, "USD"), "$1,299.00");
  // the code instead of the symbol, for what is sent to a seller
  assert.equal(formatStored(4999, "USD", { symbol: false }), "USD 49.99");
  assert.equal(formatStored(1500, "KES", { symbol: false }), "KES 1,500");
  assert.equal(formatStored(null, "USD", { empty: "–" }), "–");
  assert.equal(formatStored("abc", "USD"), "–");
});

test("rates: cleaned, aged and switched off when too old", () => {
  assert.equal(readRates(null), null);
  assert.equal(readRates({ rates: "x" }), null);
  const bad = readRates({ base: "USD", rates: { KES: -3, USD: 1 }, fetchedAt: "2026-11-28T00:00:00Z" });
  assert.equal(bad.rates.KES, undefined);
  assert.equal(ratesState(snap(), NOW), "fresh");
  assert.equal(ratesState(snap({ fetchedAt: new Date(NOW - RATE_FRESH_MS - 1).toISOString() }), NOW), "stale");
  assert.equal(ratesState(snap({ fetchedAt: new Date(NOW - RATE_MAX_AGE_MS - 1).toISOString() }), NOW), "expired");
  assert.equal(ratesState(null, NOW), "none");
  assert.equal(ratesState(snap({ fetchedAt: "not a date" }), NOW), "expired");
  assert.equal(canConvert(snap({ fetchedAt: new Date(NOW - RATE_MAX_AGE_MS - 1).toISOString() }), "USD", "KES", NOW), false);
  assert.equal(canConvert(snap({ fetchedAt: new Date(NOW - RATE_MAX_AGE_MS - 1).toISOString() }), "KES", "KES", NOW), true);
});

test("cross rates go through the base and are consistent both ways", () => {
  const s = snap();
  assert.ok(Math.abs(crossRate(s, "USD", "KES") * crossRate(s, "KES", "USD") - 1) < 1e-12);
  assert.equal(crossRate(s, "KES", "KES"), 1);
  assert.equal(convertMajor(5000, "USD", "KES", s), 6460);
  assert.equal(convertMajor(1292, "KES", "USD", s), 10);
  assert.equal(convertMajor(100, "USD", "KES", null), null);
});

test("an estimate is never below the mid-market value and rounds up by under 2%", () => {
  const s = snap();
  for (const cents of [1, 99, 499, 4999, 12345, 999999]) {
    const e = estimate(cents, "USD", "KES", s);
    const exact = convertMajor(cents, "USD", "KES", s);
    assert.ok(e.major >= exact, `${cents}c: ${e.major} < ${exact}`);
    assert.ok(e.major <= exact * (1 + 0.01) * (1 + MAX_ROUNDING) + 1, `${cents}c rounded too far: ${e.major}`);
  }
  for (const kes of [1, 20, 150, 1500, 6457, 250000]) {
    const e = estimate(kes, "KES", "USD", s);
    const exact = convertMajor(kes, "KES", "USD", s);
    assert.ok(e.major >= exact, `${kes} KES: ${e.major} < ${exact}`);
  }
});

test("estimates are friendly numbers, and a positive price never becomes zero", () => {
  const s = snap();
  assert.equal(estimate(5000, "USD", "KES", s).stored, 6600); // 50 x 129.2 = 6460, +1% = 6524.6 -> 6,600 (step 100)
  assert.equal(estimate(1, "KES", "USD", s).stored, 1); // 1 shilling is under a cent: still at least one cent
  assert.equal(estimate(0, "KES", "USD", s).stored, 0);
  assert.equal(estimate(100, "USD", "KES", null), null);
});

test("monotonic: a dearer price never converts to a cheaper estimate (so sorting by price stays right)", () => {
  const s = snap();
  let last = 0;
  for (let cents = 1; cents <= 200000; cents += 997) {
    const e = estimate(cents, "USD", "KES", s).stored;
    assert.ok(e >= last, `${cents}: ${e} < ${last}`);
    last = e;
  }
});

test("steps: friendly, at most 2% of the value, never below the smallest unit", () => {
  assert.equal(stepFor(6524.6, "KES"), 100);
  assert.equal(stepFor(12.4, "USD"), 0.1);
  assert.equal(stepFor(3, "KES"), 1);
  assert.equal(roundUp(6524.6, "KES"), 6600);
  assert.equal(roundUp(12.351, "USD"), 12.4);
  assert.equal(roundUp(10, "USD"), 10);
});

test("display: same currency is exact, different is an estimate, no rate falls back to the seller's own price", () => {
  setMoneyDisplay({ currency: "KES", rates: snap(), now: () => NOW });
  assert.equal(formatMoney(1500, "KES"), "KES 1,500");
  assert.equal(formatMoney(5000, "USD"), "≈ KES 6,600");
  assert.equal(formatNative(5000, "USD"), "USD 50.00"); // what the seller is sending/asking: never converted, and written with the code, never the symbol
  assert.equal(priceView(5000, "USD").converted, true);
  setMoneyDisplay({ currency: "USD" });
  assert.equal(formatMoney(129200, "KES"), "≈ $1,010"); // 129,200 KES = $1,000, +1%
  setMoneyDisplay({ rates: null });
  assert.equal(formatMoney(5000, "USD"), "$50.00");
  assert.equal(formatMoney(1500, "KES"), "KES 1,500");
  setMoneyDisplay({ rates: snap({ fetchedAt: new Date(NOW - RATE_MAX_AGE_MS - 1).toISOString() }), now: () => NOW });
  assert.equal(formatMoney(1500, "KES"), "KES 1,500");
});

test("default state changes nothing: KES shop, KES visitor, no rates", () => {
  assert.equal(formatMoney(2800), "KES 2,800");
  assert.equal(formatMoney(null), "");
});

test("which currency to show: a choice always wins; any Kenya signal means KES; a VPN or a US-language phone never flips a Kenyan", () => {
  assert.deepEqual(resolveDisplayCurrency({ saved: "KES", locale: "en-US", ipCountry: "US" }), { currency: "KES", source: "saved" });
  assert.deepEqual(resolveDisplayCurrency({ saved: "USD", locale: "en-KE", ipCountry: "KE" }), { currency: "USD", source: "saved" });
  assert.deepEqual(resolveDisplayCurrency({ locale: "en-KE", ipCountry: "US" }), { currency: "KES", source: "locale" }); // Kenyan on a US VPN
  assert.deepEqual(resolveDisplayCurrency({ locale: "en-US", ipCountry: "KE" }), { currency: "KES", source: "ip" }); // en-US phone in Kenya
  assert.deepEqual(resolveDisplayCurrency({ locale: "en", ipCountry: "KE" }), { currency: "KES", source: "ip" });
  assert.deepEqual(resolveDisplayCurrency({ locale: "en-GB", ipCountry: "GB" }), { currency: "USD", source: "ip" });
  assert.deepEqual(resolveDisplayCurrency({ locale: "en-US" }), { currency: "KES", source: "default" }); // a language alone never leaves KES
  assert.deepEqual(resolveDisplayCurrency({ locale: "en-GB" }), { currency: "KES", source: "default" });
  assert.deepEqual(resolveDisplayCurrency({ locale: "en", ipCountry: "us" }), { currency: "USD", source: "ip" });
  assert.deepEqual(resolveDisplayCurrency({ sellerCurrency: "USD" }), { currency: "USD", source: "seller" });
  assert.deepEqual(resolveDisplayCurrency({}), { currency: "KES", source: "default" });
  assert.deepEqual(resolveDisplayCurrency({ saved: "EUR" }), { currency: "KES", source: "saved" });
  assert.equal(currencyForCountry("tz"), "USD");
  assert.equal(currencyForCountry(""), null);
});

import { comparablePrice } from "./index.js";

test("comparablePrice: the same figure the card shows, in the visitor's currency, or null when it cannot be compared", () => {
  const fx = { currency: "KES", rates: snap(), now: () => NOW };
  assert.equal(comparablePrice(1500, "KES", fx), 1500);            // same currency: exact
  assert.equal(comparablePrice(5000, "USD", fx), 6600);            // USD 50 -> the card's "≈ KES 6,600"
  assert.equal(comparablePrice(129200, "KES", { ...fx, currency: "USD" }), 1010);
  assert.equal(comparablePrice(4999, "USD", { ...fx, currency: "USD" }), 49.99);
  assert.equal(comparablePrice(5000, "USD", { currency: "KES", rates: null }), null);   // no rates
  assert.equal(comparablePrice(5000, "USD", { currency: "KES" }), null);
  assert.equal(comparablePrice(5000, "USD", undefined), null);     // no fx at all: the visitor is in KES with no rates
  assert.equal(comparablePrice(1500, "KES", undefined), 1500);
  const old = snap({ fetchedAt: new Date(NOW - RATE_MAX_AGE_MS - 1).toISOString() });
  assert.equal(comparablePrice(5000, "USD", { currency: "KES", rates: old, now: () => NOW }), null);   // too old
  for (const bad of [null, undefined, "", "abc", NaN]) assert.equal(comparablePrice(bad, "USD", fx), null);
  // it is exactly what the card shows
  assert.equal(comparablePrice(5000, "USD", fx), estimate(5000, "USD", "KES", fx.rates).major);
});

import * as shared from "../index.js";
import * as money from "./index.js";

test("nothing in the money module is silently shadowed by another export of @epicmkt/shared", () => {
  // `export *` loses to an explicit export of the same name, without any error: this is how a money function can quietly become a different one.
  for (const name of Object.keys(money)) assert.strictEqual(shared[name], money[name], `shared.${name} is not the money module's ${name}`);
});

import { labelOf, symbolOf, moneyDigits } from "./index.js";

test("a dollar is written with its symbol for people and with its code for a seller; a shilling always with its code", () => {
  assert.equal(symbolOf("USD"), "$");
  assert.equal(symbolOf("KES"), null);
  assert.equal(labelOf("USD"), "$");
  assert.equal(labelOf("KES"), "KES");
  setMoneyDisplay({ currency: "USD", rates: snap(), now: () => NOW });
  assert.equal(formatMoney(129200, "KES"), "≈ $1,010");
  assert.deepEqual(moneyDigits(129200, "KES"), { digits: "1,010", currency: "USD", label: "$", converted: true });
  assert.deepEqual(moneyDigits(4999, "USD"), { digits: "49.99", currency: "USD", label: "$", converted: false });
  setMoneyDisplay({ currency: "KES" });
  assert.deepEqual(moneyDigits(1500, "KES"), { digits: "1,500", currency: "KES", label: "KES", converted: false });
  assert.deepEqual(moneyDigits(5000, "USD"), { digits: "6,600", currency: "KES", label: "KES", converted: true });
});
