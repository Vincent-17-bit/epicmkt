// The shilling-per-dollar rate, read from ExchangeRate-API's open endpoint (https://www.exchangerate-api.com/docs/free).
// It updates once a day, so /api/rate asks it rarely and the CDN keeps the answer.

export const RATE_URL = "https://open.er-api.com/v6/latest/USD";

// A rate outside this range is a bad answer, not a market move: keep the one we already have.
const MIN = 20;
const MAX = 1000;

export function parseRate(body) {
  if (!body || body.result !== "success") return null;
  const rate = Number(body.rates?.KES);
  if (!Number.isFinite(rate) || rate < MIN || rate > MAX) return null;
  const updated = Number(body.time_last_update_unix);
  return { kesPerUsd: Math.round(rate * 100) / 100, updated: Number.isFinite(updated) && updated > 0 ? updated * 1000 : null };
}
