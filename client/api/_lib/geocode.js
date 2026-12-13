export const MAX_QUERY = 80;
export const MIN_QUERY = 2;
export const MAX_RESULTS = 10;

/** A position that exists on Earth. (The location search used to accept only points inside Kenya.) */
export const onEarth = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

const text = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const first = (obj, keys) => keys.map((k) => text(obj?.[k])).find(Boolean) ?? "";
const round = (n, places) => Math.round(n * 10 ** places) / 10 ** places;

export function parseRequest(params) {
  const q = text(params.get("q") ?? "");
  const lat = Number(params.get("lat"));
  const lng = Number(params.get("lng"));
  const hasPoint = params.get("lat") !== null && params.get("lng") !== null && onEarth(lat, lng);
  if (q) {
    if (q.length < MIN_QUERY || q.length > MAX_QUERY) return { error: "bad_query" };
    // A position next to a search only ranks nearer places first. It is rounded to about 11 km so searches from one area share a cache entry.
    return { op: "search", q, ...(hasPoint ? { near: { lat: round(lat, 1), lng: round(lng, 1) } } : {}) };
  }
  if (!hasPoint) return { error: "bad_position" };
  return { op: "reverse", lat: round(lat, 4), lng: round(lng, 4) };
}

export const searchUrl = (base, q, near = null) => {
  const url = new URL("/api/", base);
  const query = { q, limit: "20", lang: "en" };
  if (near) Object.assign(query, { lat: String(near.lat), lon: String(near.lng), location_bias_scale: "0.4" });
  url.search = new URLSearchParams(query).toString();
  return url.toString();
};

export const reverseUrl = (base, lat, lng) => {
  const url = new URL("/reverse", base);
  url.search = new URLSearchParams({ format: "jsonv2", lat: String(lat), lon: String(lng), zoom: "18", addressdetails: "1", "accept-language": "en" }).toString();
  return url.toString();
};

const labelOf = (name, context) => (context && context.toLowerCase() !== name.toLowerCase() ? `${name}, ${context}` : name);
const join = (parts) => {
  const seen = new Set();
  return parts.filter((p) => p && !seen.has(p.toLowerCase()) && seen.add(p.toLowerCase())).join(", ");
};
const KIND_WORDS = { marketplace: "Market", place_of_worship: "Place of worship", bus_station: "Bus station", post_office: "Post office", social_facility: "Social facility", kindergarten: "Nursery school", college: "College", university: "University", hospital: "Hospital", clinic: "Clinic", doctors: "Clinic", pub: "Bar", bar: "Bar", nightclub: "Club", hotel: "Hotel", guest_house: "Guest house", hostel: "Hostel", mortuary: "Mortuary", funeral_directors: "Funeral home", police: "Police station", pitch: "Sports field", playground: "Playground", stadium: "Stadium", fuel: "Petrol station", bank: "Bank", pharmacy: "Pharmacy", supermarket: "Supermarket", mall: "Mall", school: "School", suburb: "Area", neighbourhood: "Area", quarter: "Area", residential: "Estate", industrial: "Industrial area", factory: "Factory", works: "Factory", house: "House", apartments: "Apartments", residential_building: "Residential building" };
const kindOf = (value) => KIND_WORDS[value] ?? (value && !["yes", "no"].includes(value) ? value.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : "");

/** The place a position is at, from a Nominatim reverse answer: { name, label, area } or null. `label` is as exact as the map data allows
 *  (a named building or shop, else the road, then the area and town); `area` is the short form ("Kilimani, Nairobi") for the header. */
export function placeFromReverse(body) {
  const a = body?.address;
  if (!a) return null;
  const area = first(a, ["neighbourhood", "suburb", "quarter", "city_district", "borough", "hamlet", "village", "isolated_dwelling", "locality", "farm"]);
  const town = first(a, ["city", "town", "village", "municipality", "county", "state_district", "region", "state"]);
  const named = text(body?.name);
  const road = first(a, ["road", "pedestrian", "footway"]);
  const specific = named || [text(a.house_number), road].filter(Boolean).join(" ") || "";
  const short = join([area || (specific ? "" : town), town]);
  if (!specific && !short) return null;
  // Outside the home country the country is named too ("Springfield" exists in many), and in a small place the region is, so the place is never ambiguous.
  const away = text(a.country_code).toLowerCase() === "ke" ? "" : text(a.country);
  const region = !text(a.city) && !text(a.town) ? first(a, ["county", "state_district", "state"]) : "";
  const label = join([specific, area, town, region, away]);
  return { name: specific || area || town, label, area: short || label };
}

/** Places from a Photon (GeoJSON) answer, best first, without duplicates: [{ name, label, lat, lng, kind }].
 *  Anything with a name and a position counts: areas, estates, schools, hospitals, markets, bars, churches, bus stations, streets, houses. */
export function placesFromSearch(body) {
  const seen = new Set();
  const out = [];
  for (const f of Array.isArray(body?.features) ? body.features : []) {
    const p = f?.properties ?? {};
    const [lng, lat] = Array.isArray(f?.geometry?.coordinates) ? f.geometry.coordinates.map(Number) : [];
    const name = text(p.name) || [text(p.housenumber), text(p.street)].filter(Boolean).join(" ");
    if (!name || p.type === "country" || !onEarth(lat, lng)) continue;
    const away = text(p.countrycode).toUpperCase() === "KE" ? "" : text(p.country);
    const label = join([name, first(p, ["district", "locality", "suburb"]), first(p, ["city", "county", "state"]), away]);
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, label, lat: round(lat, 5), lng: round(lng, 5), kind: kindOf(text(p.osm_value)) });
    if (out.length >= MAX_RESULTS) break;
  }
  return out;
}

/** Nominatim search, the second source when the first finds nothing. It knows very small places: hamlets, farms, single buildings. */
export const nominatimSearchUrl = (base, q, near = null) => {
  const url = new URL("/search", base);
  const query = { q, format: "jsonv2", addressdetails: "1", limit: "10", "accept-language": "en", dedupe: "1" };
  if (near) Object.assign(query, { viewbox: `${near.lng - 2},${near.lat + 2},${near.lng + 2},${near.lat - 2}`, bounded: "0" });
  url.search = new URLSearchParams(query).toString();
  return url.toString();
};

export function placesFromNominatim(body) {
  const seen = new Set();
  const out = [];
  for (const r of Array.isArray(body) ? body : []) {
    const lat = Number(r?.lat);
    const lng = Number(r?.lon);
    const a = r?.address ?? {};
    const name = text(r?.name) || text(r?.display_name).split(",")[0].trim();
    if (!name || r?.addresstype === "country" || r?.type === "country" || !onEarth(lat, lng)) continue;
    const near = first(a, ["suburb", "neighbourhood", "hamlet", "village", "locality"]);
    const town = first(a, ["city", "town", "municipality", "county", "state_district", "state"]);
    const away = text(a.country_code).toLowerCase() === "ke" ? "" : text(a.country);
    const label = join([name, near, town, away]);
    if (seen.has(label.toLowerCase())) continue;
    seen.add(label.toLowerCase());
    out.push({ name, label, lat: round(lat, 5), lng: round(lng, 5), kind: kindOf(text(r?.type)) });
    if (out.length >= MAX_RESULTS) break;
  }
  return out;
}

/** Mapbox Geocoding v6 (used only when MAPBOX_TOKEN is set). It covers addresses, streets, neighbourhoods, towns and villages worldwide. */
export const mapboxSearchUrl = (token, q, near = null) => {
  const url = new URL("https://api.mapbox.com/search/geocode/v6/forward");
  const query = { q, access_token: token, limit: "10", language: "en", autocomplete: "true", permanent: "false" };
  if (near) query.proximity = `${near.lng},${near.lat}`;
  url.search = new URLSearchParams(query).toString();
  return url.toString();
};

export function placesFromMapbox(body) {
  const out = [];
  for (const f of Array.isArray(body?.features) ? body.features : []) {
    const p = f?.properties ?? {};
    const lat = Number(p.coordinates?.latitude ?? f?.geometry?.coordinates?.[1]);
    const lng = Number(p.coordinates?.longitude ?? f?.geometry?.coordinates?.[0]);
    const name = text(p.name);
    if (!name || p.feature_type === "country" || !onEarth(lat, lng)) continue;
    const context = text(p.place_formatted);
    out.push({ name, label: join([name, context.replace(/, Kenya$/i, "")]), lat: round(lat, 5), lng: round(lng, 5), kind: kindOf(text(p.feature_type)) });
  }
  return out;
}

/** Joins answers from several sources: best source first, the same place (same name and within about 150 m, or the same label) shown once. */
export function mergeResults(lists, max = MAX_RESULTS) {
  const out = [];
  for (const list of lists) {
    for (const p of list) {
      const dup = out.some((o) => o.label.toLowerCase() === p.label.toLowerCase() || (o.name.toLowerCase() === p.name.toLowerCase() && Math.abs(o.lat - p.lat) < 0.0015 && Math.abs(o.lng - p.lng) < 0.0015));
      if (!dup) out.push(p);
      if (out.length >= max) return out;
    }
  }
  return out;
}

/** Ways to ask again when a search finds nothing: "Hope School, Kisumu" also as "Hope School Kisumu", and without a trailing "near me" style word. */
export function queryVariants(q) {
  const base = text(q);
  const set = new Set([base]);
  if (base.includes(",")) set.add(text(base.replace(/,/g, " ")));
  const trimmed = text(base.replace(/\b(near me|nearby|around here|close to me)\b/gi, ""));
  if (trimmed.length >= MIN_QUERY) set.add(trimmed);
  return [...set];
}
