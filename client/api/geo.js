// /api/geo: the country this connection appears to be in, as a HINT for which currency to show. Nothing else.
//
// It is only a guess: a VPN, a corporate proxy, a mobile carrier's shared address or a roaming SIM can put a visitor in another
// country, so the page treats the answer as the weakest signal, never overrides a choice the visitor made, and always offers a
// switch. The IP address is not read, stored or logged here; the platform's own country header is passed through and nothing else.
//
// The answer is never cached (no-store): a cached answer would give one visitor's country to the next visitor, and to every
// installed copy of the app (see the service worker rules in vite.config.js, which also keep /api/ out of the app shell).

export const config = { runtime: "edge" };

// Vercel sets x-vercel-ip-country; Cloudflare sets cf-ipcountry. "XX" and "T1" (Tor) mean unknown.
const COUNTRY_HEADERS = ["x-vercel-ip-country", "cf-ipcountry"];

export const countryFrom = (headers) => {
  for (const name of COUNTRY_HEADERS) {
    const value = headers.get(name)?.trim().toUpperCase();
    if (value && /^[A-Z]{2}$/.test(value) && value !== "XX" && value !== "T1") return value;
  }
  return null;
};

export default function handler(req) {
  return new Response(JSON.stringify({ country: countryFrom(req.headers) }), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}
