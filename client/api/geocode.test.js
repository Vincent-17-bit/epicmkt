import { afterEach, describe, expect, it, vi } from "vitest";
import handler from "./geocode.js";

const call = (qs, method = "GET") => handler(new Request(`https://epicmkt.test/api/geocode?${qs}`, { method }));
const upstream = (body, ok = true) => vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok, json: async () => body }));
afterEach(() => vi.unstubAllGlobals());

describe("/api/geocode", () => {
  it("finds areas for a search, cached for a day", async () => {
    upstream({ features: [{ geometry: { coordinates: [36.78, -1.29] }, properties: { name: "Kilimani", city: "Nairobi", countrycode: "KE", osm_key: "place", osm_value: "suburb" } }] });
    const res = await call("q=kilimani&lat=-1.29&lng=36.78");
    expect(res.status).toBe(200);
    expect((await res.json()).results[0].label).toBe("Kilimani, Nairobi");
    expect(fetch.mock.calls[0][0]).toContain("lat=-1.3");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=86400");
    const [url, init] = fetch.mock.calls[0];
    expect(url).toContain("photon.komoot.io");
    expect(init.headers["User-Agent"]).toMatch(/^EpicMKT/);
    expect(init.headers.Cookie).toBeUndefined();
  });

  it("names the area of a position and sends only the rounded position", async () => {
    upstream({ name: "Yaya Centre", address: { country_code: "ke", suburb: "Kilimani", city: "Nairobi" } });
    const res = await call("lat=-1.291234&lng=36.784567");
    expect((await res.json()).results).toEqual([{ name: "Yaya Centre", label: "Yaya Centre, Kilimani, Nairobi", area: "Kilimani, Nairobi", lat: -1.2912, lng: 36.7846 }]);
    const url = fetch.mock.calls[0][0];
    expect(url).toContain("nominatim.openstreetmap.org");
    expect(url).toContain("lat=-1.2912");
    expect(url).not.toContain("-1.291234");
  });

  it("answers an empty list for an unknown spot, with a short cache", async () => {
    upstream({ address: { country_code: "ke" } });
    const res = await call("lat=-1.29&lng=36.78");
    expect((await res.json()).results).toEqual([]);
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=3600");
  });

  it("refuses bad requests without asking upstream", async () => {
    upstream({});
    expect((await call("q=k")).status).toBe(400);
    expect((await call("lat=95&lng=0")).status).toBe(400);
    expect((await call("q=kilimani", "POST")).status).toBe(405);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("gives a 502 that is never cached when upstream fails or times out", async () => {
    upstream({}, false);
    const bad = await call("q=kilimani");
    expect(bad.status).toBe(502);
    expect(bad.headers.get("Cache-Control")).toBe("no-store");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")));
    expect((await call("q=kilimani")).status).toBe(502);
  });
});

describe("/api/geocode search sources", () => {
  it("joins several sources and shows a place once", async () => {
    const photon = { features: [{ geometry: { coordinates: [34.77, -0.09] }, properties: { name: "Hope School", city: "Kisumu", countrycode: "KE", osm_key: "amenity", osm_value: "school" } }] };
    const osm = [{ name: "Hope School", lat: "-0.0901", lon: "34.7701", type: "school", address: { city: "Kisumu", country_code: "ke" } }, { name: "Hope Hospital", lat: "-0.1", lon: "34.8", type: "hospital", address: { city: "Kisumu", country_code: "ke" } }];
    vi.stubGlobal("fetch", vi.fn(async (url) => ({ ok: true, json: async () => (String(url).includes("photon") ? photon : osm) })));
    const out = (await (await call("q=hope")).json()).results;
    expect(out.map((p) => p.name)).toEqual(["Hope School", "Hope Hospital"]);
  });
  it("asks again in a simpler form when nothing is found, and uses Mapbox only with a token", async () => {
    const { queryVariants } = await import("./_lib/geocode.js");
    expect(queryVariants("Hope School, Kisumu near me")).toEqual(["Hope School, Kisumu near me", "Hope School  Kisumu near me".replace(/\s+/g, " "), "Hope School, Kisumu"]);
    const f = vi.fn(async () => ({ ok: true, json: async () => ({ features: [] }) }));
    vi.stubGlobal("fetch", f);
    await call("q=zzzz");
    expect(f.mock.calls.some(([u]) => String(u).includes("mapbox"))).toBe(false);
  });
});
