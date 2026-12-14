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

// The rate for converting a USD shop's amounts to shillings on the server. One lookup an hour per instance; a failed lookup keeps the
// last good rate, and before any has been read the shared estimate is used.
let known = { rate: null, at: 0 };
export async function currentRate({ fetcher = fetch, now = Date.now(), url = RATE_URL, fallback = 129 } = {}) {
  if (known.rate && now - known.at < 60 * 60 * 1000) return known.rate;
  try {
    const res = await fetcher(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(3000) });
    const parsed = res.ok ? parseRate(await res.json()) : null;
    if (parsed) known = { rate: parsed.kesPerUsd, at: now };
  } catch {
    /* keep the last good rate */
  }
  return known.rate ?? fallback;
}
export const resetRateForTests = () => { known = { rate: null, at: 0 }; };
