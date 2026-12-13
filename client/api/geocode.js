// /api/geocode: area names for the location sheet. ?q=kilimani finds places anywhere in the world; ?lat=..&lng=.. names the area a position is in.
// Only a text or a position rounded to about 11 m goes upstream (OpenStreetMap's Photon and Nominatim, or your own: GEOCODE_SEARCH_URL,
// GEOCODE_REVERSE_URL), with our own User-Agent and nothing from the visitor. Answers are cached by the CDN for a day, so a busy area costs
// one lookup. No key is needed.

import { mapboxSearchUrl, mergeResults, nominatimSearchUrl, placesFromMapbox, queryVariants, parseRequest, placeFromReverse, placesFromNominatim, placesFromSearch, reverseUrl, searchUrl } from "./_lib/geocode.js";

export const config = { runtime: "edge" };

const env = (name) => (typeof process !== "undefined" ? process.env?.[name] : undefined);
const SEARCH_BASE = () => env("GEOCODE_SEARCH_URL") || "https://photon.komoot.io";
const REVERSE_BASE = () => env("GEOCODE_REVERSE_URL") || "https://nominatim.openstreetmap.org";
const agent = () => `EpicMKT/1.0 (${env("GEOCODE_CONTACT") || "https://epicmkt.app"})`;

const json = (body, status, cache) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache } });

const OK = "public, s-maxage=86400, stale-while-revalidate=604800";
const NONE = "no-store";

export default async function handler(req) {
  if (req.method !== "GET") return json({ results: [], error: "method" }, 405, NONE);
  const ask = parseRequest(new URL(req.url).searchParams);
  if (ask.error) return json({ results: [], error: ask.error }, 400, NONE);
  if (ask.op === "search") return search(ask);
  try {
    const url = reverseUrl(REVERSE_BASE(), ask.lat, ask.lng);
    const res = await fetch(url, { headers: { "User-Agent": agent(), Accept: "application/json", "Accept-Language": "en" }, signal: AbortSignal.timeout(3500) });
    if (!res.ok) return json({ results: [], error: "upstream" }, 502, NONE);
    const body = await res.json();
    const place = placeFromReverse(body);
    return json({ results: place ? [{ ...place, lat: ask.lat, lng: ask.lng }] : [] }, 200, place ? OK : "public, s-maxage=3600");
  } catch {
    return json({ results: [], error: "upstream" }, 502, NONE);
  }
}

const ask1 = async (url, parse) => {
  try {
    const res = await fetch(url, { headers: { "User-Agent": agent(), Accept: "application/json", "Accept-Language": "en" }, signal: AbortSignal.timeout(3500) });
    return res.ok ? parse(await res.json()) : null;
  } catch {
    return null;
  }
};

// Every source is asked at once and the answers are joined, best source first, so a place that one source lacks is still found by another:
// Mapbox when MAPBOX_TOKEN is set (addresses and towns worldwide), Photon (OpenStreetMap places of every kind), then Nominatim (hamlets, farms, single buildings).
// When all of them find nothing, the question is asked again in simpler forms ("School, Town" as "School Town").
async function search(ask) {
  const token = env("MAPBOX_TOKEN");
  let merged = [];
  let failed = 0;
  let tried = 0;
  for (const q of queryVariants(ask.q)) {
    tried += 1;
    const lists = await Promise.all([
      token ? ask1(mapboxSearchUrl(token, q, ask.near), placesFromMapbox) : null,
      ask1(searchUrl(SEARCH_BASE(), q, ask.near), placesFromSearch),
      ask1(nominatimSearchUrl(REVERSE_BASE(), q, ask.near), placesFromNominatim)
    ]);
    if (lists.filter((l) => l !== null).length === 0 && !token) failed += 1;
    merged = mergeResults(lists.map((l) => l ?? []));
    if (merged.length) break;
  }
  if (!merged.length && failed > 0 && failed === tried) return json({ results: [], error: "upstream" }, 502, NONE);
  return json({ results: merged }, 200, merged.length ? OK : "public, s-maxage=3600");
}
