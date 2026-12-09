import { test } from "node:test";
import assert from "node:assert/strict";
import { RATE_MAX_AGE_MS } from "./rates.js";
import { AGREE_WITHIN, FX_PROVIDERS, MAX_READING_AGE_MS, consensus, parseCurrencyApi, parseErApi } from "./providers.js";

const NOW = Date.parse("2026-11-30T12:00:00Z");
const erApi = { result: "success", base_code: "USD", time_last_update_unix: Math.floor(Date.parse("2026-11-30T00:02:31Z") / 1000), rates: { USD: 1, KES: 129.2, EUR: 0.86 } };
const currencyApi = { date: "2026-11-30", usd: { kes: 129.35, eur: 0.86, usd: 1 } };

test("er-api: the documented shape is read, anything else is not", () => {
  const r = parseErApi(erApi, ["KES"]);
  assert.deepEqual(r.rates, { KES: 129.2 });
  assert.equal(r.asOf, "2026-11-30T00:02:31.000Z");
  assert.equal(parseErApi({ result: "error", "error-type": "quota-reached" }, ["KES"]), null);
  assert.equal(parseErApi({ ...erApi, base_code: "EUR" }, ["KES"]), null);   // a wrong base would be a wrong rate
  assert.equal(parseErApi(null, ["KES"]), null);
  assert.equal(parseErApi("<html>", ["KES"]), null);
  assert.deepEqual(parseErApi({ ...erApi, rates: { KES: "abc", EUR: -1 } }, ["KES", "EUR"]).rates, {});
});

test("currency-api: lower-case codes, a date instead of a time", () => {
  const r = parseCurrencyApi(currencyApi, ["KES"]);
  assert.deepEqual(r.rates, { KES: 129.35 });
  assert.equal(r.asOf, "2026-11-30T00:00:00.000Z");
  assert.equal(parseCurrencyApi({ date: "2026-11-30" }, ["KES"]), null);
  assert.equal(parseCurrencyApi({ usd: { kes: null } }, ["KES"]).rates.KES, undefined);
  assert.equal(parseCurrencyApi({ date: "yesterday", usd: { kes: 1 } }, ["KES"]).asOf, null);
});

test("both providers are listed with a fallback host for the one that has one", () => {
  assert.deepEqual(FX_PROVIDERS.map((p) => p.id), ["er-api", "currency-api"]);
  assert.equal(FX_PROVIDERS[1].urls.length, 2);
  assert.ok(FX_PROVIDERS.every((p) => p.urls.every((u) => u.startsWith("https://"))));
});

test("two sources that agree give their average", () => {
  const r = consensus([{ id: "a", rates: { KES: 129.2 }, asOf: null }, { id: "b", rates: { KES: 129.35 }, asOf: null }], ["KES"], { now: NOW });
  assert.equal(r.rates.KES, 129.275);
  assert.equal(r.notes.KES, "agreed");
  assert.deepEqual(r.used, ["a", "b"]);
});

test("two sources that disagree by more than 2% give NOTHING, so one bad feed cannot move a price", () => {
  const r = consensus([{ id: "a", rates: { KES: 129.2 } }, { id: "b", rates: { KES: 140 } }], ["KES"], { now: NOW });
  assert.deepEqual(r.rates, {});
  assert.equal(r.notes.KES, "disagree");
  assert.equal(AGREE_WITHIN, 0.02);
  // just inside the limit is fine
  assert.equal(consensus([{ id: "a", rates: { KES: 100 } }, { id: "b", rates: { KES: 101.9 } }], ["KES"], { now: NOW }).notes.KES, "agreed");
  assert.equal(consensus([{ id: "a", rates: { KES: 100 } }, { id: "b", rates: { KES: 102.1 } }], ["KES"], { now: NOW }).notes.KES, "disagree");
});

test("one source alone is used, and none at all is reported as missing", () => {
  const one = consensus([{ id: "a", rates: { KES: 129.2 } }, { id: "b", rates: {} }], ["KES"], { now: NOW });
  assert.deepEqual([one.rates.KES, one.notes.KES, one.used], [129.2, "single_source", ["a"]]);
  const none = consensus([], ["KES"], { now: NOW });
  assert.deepEqual([none.rates, none.notes.KES], [{}, "missing"]);
  assert.deepEqual(consensus(null, ["KES"], { now: NOW }).notes, { KES: "missing" });
});

test("a reading older than 72 hours is ignored; an unknown date is allowed", () => {
  const old = "2026-11-26T00:00:00Z";
  const r = consensus([{ id: "a", rates: { KES: 129.2 }, asOf: old }, { id: "b", rates: { KES: 129.3 }, asOf: "2026-11-30T00:00:00Z" }], ["KES"], { now: NOW });
  assert.deepEqual([r.rates.KES, r.notes.KES, r.used], [129.3, "single_source", ["b"]]);
  assert.equal(consensus([{ id: "a", rates: { KES: 129.2 }, asOf: old }], ["KES"], { now: NOW }).notes.KES, "missing");
  assert.equal(consensus([{ id: "a", rates: { KES: 129.2 }, asOf: null }], ["KES"], { now: NOW }).notes.KES, "single_source");
});

test("each currency is judged on its own", () => {
  const r = consensus([{ id: "a", rates: { KES: 129.2, UGX: 3700 } }, { id: "b", rates: { KES: 129.3, UGX: 4200 } }], ["KES", "UGX"], { now: NOW });
  assert.deepEqual(r.notes, { KES: "agreed", UGX: "disagree" });
  assert.deepEqual(Object.keys(r.rates), ["KES"]);
});

test("the reading age limit is the same 72 hours the rates themselves expire after", () => {
  assert.equal(MAX_READING_AGE_MS, RATE_MAX_AGE_MS);
});
