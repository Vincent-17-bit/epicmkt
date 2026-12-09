// Where exchange rates come from, and how two sources become one rate. Pure: the fetching is done by supabase/functions/fx-rates.
//
// Two independent free sources, so one provider's glitch cannot set a price:
//   er-api        https://open.er-api.com/v6/latest/USD        { result: "success", base_code: "USD", time_last_update_unix, rates: { KES: 129.2 } }
//                 ExchangeRate-API's open endpoint: no key, once a day, rate limited, and it REQUIRES attribution to exchangerate-api.com.
//   currency-api  @fawazahmed0/currency-api (jsDelivr, mirrored on currency-api.pages.dev)
//                 { date: "2026-11-30", usd: { kes: 129.2 } }   lower-case codes, daily, no key, no rate limit.
//
// Rules (each is tested): a reading older than 72 hours is ignored (a provider can keep serving yesterday's file for days); a rate counts
// only if it is a positive finite number; two readings that agree within 2% give their average; two that DISAGREE give nothing (the last
// stored rate stays, and the admin page shows it ageing); one reading alone is accepted (the database still refuses a >15% jump).

// Self-contained on purpose: this file is copied as-is into the edge function bundle (scripts/sync-shared.mjs), where ./rates.js does not exist.
// MAX_READING_AGE_MS equals RATE_MAX_AGE_MS in rates.js; providers.test.js checks that they stay equal.
export const MAX_READING_AGE_MS = 72 * 60 * 60 * 1000;
export const AGREE_WITHIN = 0.02;

const positive = (n) => typeof n === "number" && Number.isFinite(n) && n > 0;
const pick = (table, wanted, lower) => {
  const out = {};
  for (const code of wanted) {
    const v = Number(table?.[lower ? code.toLowerCase() : code]);
    if (positive(v)) out[code] = v;
  }
  return out;
};

/** @returns {{ rates: Record<string, number>, asOf: string|null } | null} null when the body is not the shape this provider documents. */
export function parseErApi(json, wanted) {
  if (!json || typeof json !== "object" || json.result !== "success" || json.base_code !== "USD" || !json.rates || typeof json.rates !== "object") return null;
  const t = Number(json.time_last_update_unix);
  return { rates: pick(json.rates, wanted, false), asOf: Number.isFinite(t) && t > 0 ? new Date(t * 1000).toISOString() : null };
}

export function parseCurrencyApi(json, wanted) {
  if (!json || typeof json !== "object" || !json.usd || typeof json.usd !== "object") return null;
  const day = typeof json.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(json.date) ? Date.parse(`${json.date}T00:00:00Z`) : NaN;
  return { rates: pick(json.usd, wanted, true), asOf: Number.isFinite(day) ? new Date(day).toISOString() : null };
}

export const FX_PROVIDERS = Object.freeze([
  { id: "er-api", urls: ["https://open.er-api.com/v6/latest/USD"], parse: parseErApi },
  {
    id: "currency-api",
    urls: ["https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json", "https://latest.currency-api.pages.dev/v1/currencies/usd.json"],
    parse: parseCurrencyApi
  }
]);

/**
 * readings: [{ id, rates: { KES: 129.2 }, asOf }]  ->  { rates, notes, used }
 *   notes[code] is "agreed" | "single_source" | "disagree" | "missing", so the run can say exactly why a currency was not updated.
 */
export function consensus(readings, wanted, { now = Date.now(), agree = AGREE_WITHIN, maxAgeMs = MAX_READING_AGE_MS } = {}) {
  const fresh = (readings ?? []).filter((r) => {
    const at = r?.asOf ? Date.parse(r.asOf) : NaN;
    return !Number.isFinite(at) || now - at <= maxAgeMs; // an unknown date is allowed (the database still judges the number); a known old one is not
  });
  const rates = {};
  const notes = {};
  const usedIds = new Set();
  for (const code of wanted) {
    const values = fresh.map((r) => ({ id: r.id, v: r.rates?.[code] })).filter((x) => positive(x.v));
    if (values.length === 0) { notes[code] = "missing"; continue; }
    if (values.length === 1) { rates[code] = values[0].v; notes[code] = "single_source"; usedIds.add(values[0].id); continue; }
    const lo = Math.min(...values.map((x) => x.v));
    const hi = Math.max(...values.map((x) => x.v));
    if (hi / lo - 1 > agree) { notes[code] = "disagree"; continue; }
    rates[code] = Number((values.reduce((s, x) => s + x.v, 0) / values.length).toPrecision(10));
    notes[code] = "agreed";
    for (const x of values) usedIds.add(x.id);
  }
  return { rates, notes, used: [...usedIds].sort() };
}
