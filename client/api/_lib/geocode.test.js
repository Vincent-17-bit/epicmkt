import { describe, expect, it } from "vitest";
import { onEarth, parseRequest, placeFromReverse, placesFromSearch, reverseUrl, searchUrl } from "./geocode.js";

const params = (o) => new URLSearchParams(o);
const feature = (props, [lng, lat] = [36.78, -1.29]) => ({ geometry: { coordinates: [lng, lat] }, properties: { countrycode: "KE", osm_key: "place", osm_value: "suburb", ...props } });

describe("parseRequest", () => {
  it("reads a search and trims it", () => {
    expect(parseRequest(params({ q: "  Kilimani  " }))).toEqual({ op: "search", q: "Kilimani" });
  });
  it("keeps where the shopper is, rounded to about 11 km, only to rank nearer places first", () => {
    expect(parseRequest(params({ q: "Co-op bank", lat: "-1.2912", lng: "36.7845" }))).toEqual({ op: "search", q: "Co-op bank", near: { lat: -1.3, lng: 36.8 } });
    expect(parseRequest(params({ q: "Co-op bank", lat: "951", lng: "0" }))).toEqual({ op: "search", q: "Co-op bank" });
    expect(parseRequest(params({ q: "Pizza", lat: "51.5072", lng: "-0.1276" }))).toEqual({ op: "search", q: "Pizza", near: { lat: 51.5, lng: -0.1 } });
  });
  it("rejects a query that is too short or too long", () => {
    expect(parseRequest(params({ q: "k" })).error).toBe("bad_query");
    expect(parseRequest(params({ q: "x".repeat(81) })).error).toBe("bad_query");
  });
  it("reads a position and rounds it to about 11 m", () => {
    expect(parseRequest(params({ lat: "-1.29123", lng: "36.78456" }))).toEqual({ op: "reverse", lat: -1.2912, lng: 36.7846 });
  });
  it("takes a position anywhere on Earth, and rejects an impossible, missing or non-numeric one", () => {
    expect(parseRequest(params({ lat: "51.5", lng: "-0.12" })).op).toBe("reverse");
    expect(parseRequest(params({ lat: "-33.87", lng: "151.21" })).op).toBe("reverse");
    expect(parseRequest(params({ lat: "95", lng: "0" })).error).toBe("bad_position");
    expect(parseRequest(params({ lat: "0", lng: "181" })).error).toBe("bad_position");
    expect(parseRequest(params({ lat: "-1.29" })).error).toBe("bad_position");
    expect(parseRequest(params({ lat: "x", lng: "y" })).error).toBe("bad_position");
    expect(parseRequest(params({})).error).toBe("bad_position");
  });
});

describe("placeFromReverse", () => {
  const ke = (address, extra = {}) => ({ address: { country_code: "ke", ...address }, ...extra });
  it("names a building or shop first, then its area and town", () => {
    expect(placeFromReverse(ke({ suburb: "Kilimani", city: "Nairobi", road: "Argwings Kodhek Road" }, { name: "Yaya Centre" }))).toEqual({ name: "Yaya Centre", label: "Yaya Centre, Kilimani, Nairobi", area: "Kilimani, Nairobi" });
  });
  it("uses the road, with a house number, when the spot has no name", () => {
    expect(placeFromReverse(ke({ house_number: "12", road: "Ngong Road", suburb: "Kilimani", city: "Nairobi" })).label).toBe("12 Ngong Road, Kilimani, Nairobi");
    expect(placeFromReverse(ke({ road: "Ngong Road", suburb: "Kilimani", city: "Nairobi" })).label).toBe("Ngong Road, Kilimani, Nairobi");
  });
  it("prefers a neighbourhood over a suburb for the area", () => {
    expect(placeFromReverse(ke({ neighbourhood: "Lavington Green", suburb: "Lavington", city: "Nairobi" })).area).toBe("Lavington Green, Nairobi");
  });
  it("uses a town alone when there is nothing smaller, and never repeats a name", () => {
    expect(placeFromReverse(ke({ town: "Kitale", county: "Trans Nzoia" }))).toEqual({ name: "Kitale", label: "Kitale", area: "Kitale" });
    expect(placeFromReverse(ke({ city: "Nairobi", state: "Nairobi" })).label).toBe("Nairobi");
  });
  it("works in a village with only a road", () => {
    expect(placeFromReverse(ke({ village: "Maseno", county: "Kisumu", road: "Kisumu-Busia Road" })).label).toBe("Kisumu-Busia Road, Maseno, Kisumu");
  });
  it("names a place in any country, and gives nothing when there is nothing to name", () => {
    expect(placeFromReverse({ address: { country_code: "ug", suburb: "Kololo", city: "Kampala" } })?.area).toBe("Kololo, Kampala");
    expect(placeFromReverse({ address: { country_code: "gb", suburb: "Soho", city: "London" } })?.area).toBe("Soho, London");
    expect(placeFromReverse(ke({}))).toBeNull();
    expect(placeFromReverse(null)).toBeNull();
  });
});

describe("placesFromSearch", () => {
  it("keeps Kenyan places with their area, town, kind and coordinates", () => {
    const out = placesFromSearch({ features: [feature({ name: "Aga Khan University Hospital", district: "Parklands", city: "Nairobi", osm_key: "amenity", osm_value: "hospital" }, [36.8167, -1.2605])] });
    expect(out).toEqual([{ name: "Aga Khan University Hospital", label: "Aga Khan University Hospital, Parklands, Nairobi", lat: -1.2605, lng: 36.8167, kind: "Hospital" }]);
  });
  it("covers the kinds of place people look for", () => {
    const kinds = { marketplace: "Market", pub: "Bar", university: "University", school: "School", hotel: "Hotel", clinic: "Clinic", mortuary: "Mortuary", place_of_worship: "Place of worship", social_facility: "Social facility", post_office: "Post office", bus_station: "Bus station", playground: "Playground", pitch: "Sports field", factory: "Factory", residential: "Estate", house: "House" };
    const features = Object.keys(kinds).map((osm_value, i) => feature({ name: `P${i}`, city: "Nairobi", osm_key: "amenity", osm_value }, [36.8 + i / 1000, -1.3]));
    expect(placesFromSearch({ features }).map((p) => p.kind)).toEqual(Object.values(kinds).slice(0, 10));
    for (const [value, kind] of Object.entries(kinds)) expect(placesFromSearch({ features: [feature({ name: "X", osm_value: value })] })[0].kind).toBe(kind);
  });
  it("names a house or street with no name from its number and street", () => {
    expect(placesFromSearch({ features: [feature({ housenumber: "7", street: "Mfangano Street", city: "Nairobi", osm_key: "building", osm_value: "yes" })] })[0]).toMatchObject({ name: "7 Mfangano Street", label: "7 Mfangano Street, Nairobi", kind: "" });
  });
  it("keeps places in every country, and drops only countries themselves and impossible positions", () => {
    const out = placesFromSearch({ features: [
      feature({ name: "Kololo", countrycode: "UG", city: "Kampala" }, [32.6, 0.33]),
      feature({ name: "Kilimani Road", osm_key: "highway", osm_value: "residential" }),
      feature({ name: "Far", city: "X" }, [10, 500]),
      feature({ name: "Kenya", type: "country" }),
      feature({ name: "Rongai", city: "Kajiado" }, [36.74, -1.39])
    ] });
    expect(out.map((p) => p.label)).toEqual(["Kololo, Kampala", "Kilimani Road", "Rongai, Kajiado"]);
  });
  it("removes duplicates and keeps at most ten", () => {
    const many = Array.from({ length: 12 }, (_, i) => feature({ name: `Area ${i}`, city: "Nairobi" }));
    expect(placesFromSearch({ features: [feature({ name: "Dup", city: "N" }), feature({ name: "dup", city: "n" }), ...many] })).toHaveLength(10);
    expect(placesFromSearch({ features: [feature({ name: "Dup", city: "N" }), feature({ name: "dup", city: "n" })] })).toHaveLength(1);
  });
  it("is empty for a bad body", () => {
    expect(placesFromSearch(null)).toEqual([]);
    expect(placesFromSearch({ features: "x" })).toEqual([]);
  });
});

describe("urls and bounds", () => {
  it("searches everything, with no place-only filter and no country box", () => {
    const url = searchUrl("https://photon.test", "kilimani");
    expect(url).toContain("q=kilimani");
    expect(url).not.toContain("osm_tag");
    expect(url).not.toContain("bbox");
    expect(url).not.toContain("location_bias_scale");
  });
  it("ranks nearer places first when it knows where the shopper is", () => {
    const url = searchUrl("https://photon.test", "co-op bank", { lat: -1.3, lng: 36.8 });
    expect(url).toContain("lat=-1.3");
    expect(url).toContain("lon=36.8");
    expect(url).toContain("location_bias_scale");
  });
  it("asks for building-level detail when naming a position", () => {
    const url = reverseUrl("https://nom.test", -1.2912, 36.7846);
    expect(url).toContain("lat=-1.2912");
    expect(url).toContain("zoom=18");
  });
  it("accepts any point on Earth and nothing else", () => {
    expect(onEarth(-1.29, 36.82)).toBe(true);
    expect(onEarth(51.5, -0.12)).toBe(true);
    expect(onEarth(-90, 180)).toBe(true);
    expect(onEarth(91, 0)).toBe(false);
    expect(onEarth(NaN, 0)).toBe(false);
  });
});

describe("small places and other countries", () => {
  it("names the country away from home and the region for a hamlet", async () => {
    const { placeFromReverse, placesFromSearch, placesFromNominatim } = await import("./geocode.js");
    expect(placeFromReverse({ address: { country_code: "us", country: "United States", hamlet: "Cave Creek", county: "Maricopa County", state: "Arizona" } }).label).toBe("Cave Creek, Maricopa County, United States");
    expect(placesFromSearch({ features: [{ geometry: { coordinates: [-93.29, 37.21] }, properties: { name: "Springfield", city: "Springfield", state: "Missouri", country: "United States", countrycode: "US" } }] })[0].label).toBe("Springfield, United States");
    const out = placesFromNominatim([{ name: "Kijiji", lat: "-3.1", lon: "37.2", type: "hamlet", address: { hamlet: "Kijiji", county: "Hai", country: "Tanzania", country_code: "tz" } }]);
    expect(out[0]).toMatchObject({ name: "Kijiji", label: "Kijiji, Hai, Tanzania", kind: "Hamlet" });
  });
});
