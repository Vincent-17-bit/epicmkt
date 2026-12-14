// /api/rate: how many Kenya shillings one US dollar buys, so a seller can type a price in dollars and see it in shillings.
// Same source and answer as the public site's /api/rate. The CDN keeps the answer; the browser never calls the provider itself.

export const config = { runtime: "edge" };

const RATE_URL = "https://open.er-api.com/v6/latest/USD";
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

export default async function handler(req) {
  if (req.method !== "GET") return json({ error: "method" }, 405, "no-store");
  try {
    const res = await fetch(env("RATE_URL") || RATE_URL, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(3500) });
    if (!res.ok) return json({ error: "upstream" }, 502, "no-store");
    const rate = parseRate(await res.json());
    if (!rate) return json({ error: "upstream" }, 502, "no-store");
    return json(rate, 200, "public, s-maxage=21600, stale-while-revalidate=86400");
  } catch {
    return json({ error: "upstream" }, 502, "no-store");
  }
}
