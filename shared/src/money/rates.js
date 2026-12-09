// Exchange rates and conversion. Pure functions; where the rates come from is somebody else's job (a cron job writes them to
// currency_rates, the browser reads one snapshot).
//
// A snapshot is { base: "USD", rates: { USD: 1, KES: 129.2 }, fetchedAt: "<ISO>", source: "..." }.
// Every rate is "units of that currency per 1 base". Cross rates are derived through the base, so A -> B -> A is consistent
// and a second source of truth never exists.
//
// A rate that is too old is NOT used: showing a week-old conversion as if it were current is worse than showing no conversion
// (the buyer still sees the seller's own price, which is always correct).

import { currencyOf, scaleOf } from "./currencies.js";

export const RATE_FRESH_MS = 36 * 60 * 60 * 1000; // up to 36 h old: shown normally
export const RATE_MAX_AGE_MS = 72 * 60 * 60 * 1000; // older than 72 h: conversions are switched off

const finitePositive = (n) => typeof n === "number" && Number.isFinite(n) && n > 0;

/** A snapshot checked and cleaned, or null when it cannot be trusted. */
export function readRates(raw) {
  if (!raw || typeof raw !== "object" || !raw.rates || typeof raw.rates !== "object") return null;
  const base = currencyOf(raw.base);
  const rates = {};
  for (const [code, value] of Object.entries(raw.rates)) {
    const cc = String(code).toUpperCase();
    if (finitePositive(Number(value))) rates[cc] = Number(value);
  }
  if (!finitePositive(rates[base])) rates[base] = 1;
  const at = Date.parse(raw.fetchedAt);
  return { base, rates, fetchedAt: Number.isFinite(at) ? new Date(at).toISOString() : null, source: typeof raw.source === "string" ? raw.source : null };
}

export const ratesAgeMs = (snapshot, now = Date.now()) => {
  const at = snapshot?.fetchedAt ? Date.parse(snapshot.fetchedAt) : NaN;
  return Number.isFinite(at) ? Math.max(0, now - at) : Infinity;
};

/** "fresh" | "stale" (still used, flagged to admin) | "expired" (not used) | "none". */
export function ratesState(snapshot, now = Date.now()) {
  if (!snapshot) return "none";
  const age = ratesAgeMs(snapshot, now);
  if (age <= RATE_FRESH_MS) return "fresh";
  if (age <= RATE_MAX_AGE_MS) return "stale";
  return "expired";
}

export const canConvert = (snapshot, from, to, now = Date.now()) => {
  if (currencyOf(from) === currencyOf(to)) return true;
  const state = ratesState(snapshot, now);
  if (state === "none" || state === "expired") return false;
  return finitePositive(snapshot.rates[currencyOf(from)]) && finitePositive(snapshot.rates[currencyOf(to)]);
};

/** How many `to` major units one `from` major unit is worth, through the base. null when a rate is missing. */
export function crossRate(snapshot, from, to) {
  const a = currencyOf(from);
  const b = currencyOf(to);
  if (a === b) return 1;
  const ra = snapshot?.rates?.[a];
  const rb = snapshot?.rates?.[b];
  return finitePositive(ra) && finitePositive(rb) ? rb / ra : null;
}

/**
 * A stored amount in one currency as an exact (unrounded) amount in major units of another. null when it cannot be
 * converted. This is the mid-market figure; it is never what anybody is charged.
 */
export function convertMajor(stored, from, to, snapshot) {
  const n = Number(stored);
  if (!Number.isFinite(n)) return null;
  const rate = crossRate(snapshot, from, to);
  // 12 significant digits: enough for any price, and it removes binary noise (10.000000000000002) before anything rounds it.
  return rate === null ? null : Number(((n / scaleOf(from)) * rate).toPrecision(12));
}
