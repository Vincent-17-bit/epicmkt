// /api/rate: how many Kenya shillings one US dollar buys, so a seller can type a price in dollars and see it in shillings.
// Same source and answer as the public site's /api/rate. The CDN keeps the answer; the browser never calls the provider itself.

export const config = { runtime: "edge" };

const RATE_URL = "https://open.er-api.com/v6/latest/USD";
// A second, independent source (daily rates). Two answers that agree are safer than one: a wrong rate would price a shop wrongly.
const RATE_URL_2 = "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json";
const AGREE = 0.02;
const MIN = 20;
const MAX = 1000;

const env = (name) => (typeof process !== "undefined" ? process.env?.[name] : undefined);
const json = (body, status, cache) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache } });

export function parseRate(body) {
  if (!body || body.result !== "success") return null;
  const rate = Number(body.rates?.KES);
  if (!Number.isFinite(rate) || rate < MIN || rate > MAX) return null;
  const updated = Number(body.time_last_update_unix);
  return { kesPerUsd: Math.round(rate * 100) / 100, updated: Number.isFinite(updated) && updated > 0 ? updated * 1000 : null };
}

/** The second source: { usd: { kes: 129.1 }, date: "2026-12-15" }. */
export function parseSecond(body) {
  const rate = Number(body?.usd?.kes);
  if (!Number.isFinite(rate) || rate < MIN || rate > MAX) return null;
  const at = Date.parse(`${body?.date}T00:00:00Z`);
  return { kesPerUsd: Math.round(rate * 100) / 100, updated: Number.isFinite(at) ? at : null };
}

/**
 * One answer from up to two: both present and within 2% -> their average (`agreed: true`); both present but far apart -> none (no price is
 * better than a wrong one); only one present -> that one (`agreed: false`); none -> null.
 */
export function combine(a, b) {
  if (a && b) {
    const gap = Math.abs(a.kesPerUsd - b.kesPerUsd) / Math.min(a.kesPerUsd, b.kesPerUsd);
    if (gap > AGREE) return null;
    const dates = [a.updated, b.updated].filter(Number.isFinite);
    return { kesPerUsd: Math.round(((a.kesPerUsd + b.kesPerUsd) / 2) * 100) / 100, updated: dates.length ? Math.min(...dates) : null, agreed: true };
  }
  const one = a ?? b;
  return one ? { ...one, agreed: false } : null;
}

const ask = async (url, parse) => {
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(3500) });
    return res.ok ? parse(await res.json()) : null;
  } catch {
    return null;
  }
};

export default async function handler(req) {
  if (req.method !== "GET") return json({ error: "method" }, 405, "no-store");
  const [first, second] = await Promise.all([ask(env("RATE_URL") || RATE_URL, parseRate), ask(env("RATE_URL_2") || RATE_URL_2, parseSecond)]);
  const rate = combine(first, second);
  if (!rate) return json({ error: "upstream" }, 502, "no-store");
  return json(rate, 200, "public, s-maxage=21600, stale-while-revalidate=86400");
}
