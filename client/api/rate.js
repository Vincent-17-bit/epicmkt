// /api/rate: how many Kenya shillings one US dollar buys, for the "show prices in USD" switch.
// One lookup upstream a few times a day (the CDN keeps the answer); visitors never call the provider themselves.
// RATE_URL overrides the source (it must answer in the same shape as open.er-api.com).

import { RATE_URL, parseRate } from "./_lib/rate.js";

export const config = { runtime: "edge" };

const env = (name) => (typeof process !== "undefined" ? process.env?.[name] : undefined);

const json = (body, status, cache) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache } });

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
