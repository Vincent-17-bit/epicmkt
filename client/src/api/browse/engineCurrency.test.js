import { describe, expect, it } from "vitest";
import { readRates } from "@epicmkt/shared";
import * as engine from "./engine.js";

// Business results: a shop's "from" price is in its own currency; Min, Max and the price sort compare in the visitor's.
const rates = readRates({ base: "USD", rates: { USD: 1, KES: 129.2 }, fetchedAt: new Date().toISOString(), source: "test" });
const fx = (currency, r = rates) => ({ currency, rates: r, now: Date.now });
const business = (id, name, fromPriceKes, currency) => ({
  id, slug: name.toLowerCase(), name, categoryId: "c", county: "k", townSlug: "t", town: "T", rating: 4, reviewCount: 1, plan: "standard", verified: false,
  flashEnds: [], offerEnds: [], createdAt: "2026-01-01T00:00:00Z", fromPriceKes, currency, country: currency === "USD" ? "US" : "KE", hours: {}, tags: [], searchText: name.toLowerCase(), lat: null, lng: null
});
const snap = { businesses: [business("a", "Kenya", 1500, "KES"), business("b", "Chicago", 5000, "USD")], categories: new Map(), clock: null };
const find = (params) => {
  try { return engine.searchBusinesses(snap, params, Date.now()).items.map((i) => i.name); } catch (e) { return `ERR ${e.message}`; }
};

describe("business search compares prices in the visitor's currency", () => {
  it("KES: USD 50 is about KES 6,600", () => {
    expect(find({ minPrice: 6000, maxPrice: 7000, fx: fx("KES") })).toEqual(["Chicago"]);
    expect(find({ minPrice: 1000, maxPrice: 2000, fx: fx("KES") })).toEqual(["Kenya"]);
  });
  it("USD: KES 1,500 is about USD 11.7 and the dollar shop is exact", () => {
    expect(find({ minPrice: 10, maxPrice: 20, fx: fx("USD") })).toEqual(["Kenya"]);
    expect(find({ minPrice: 50, maxPrice: 50, fx: fx("USD") })).toEqual(["Chicago"]);
  });
  it("sorts by price in one currency's terms", () => {
    expect(find({ sort: "price_asc", fx: fx("KES") })).toEqual(["Kenya", "Chicago"]);
    expect(find({ sort: "price_desc", fx: fx("USD") })).toEqual(["Chicago", "Kenya"]);
  });
  it("with no usable rate another currency's shop is left out of a price filter, but still listed", () => {
    expect(find({ minPrice: 1, maxPrice: 99999999, fx: fx("KES", null) })).toEqual(["Kenya"]);
    expect(find({ fx: fx("KES", null) }).sort()).toEqual(["Chicago", "Kenya"]);
  });
  it("the price range is in the visitor's currency", () => {
    expect(engine.getSearchFacets(snap, { fx: fx("KES") }).price).toEqual({ min: 1500, max: 6600 });
    const usd = engine.getSearchFacets(snap, { fx: fx("USD") }).price;
    expect(usd.max).toBe(50);
    expect(usd.min).toBeGreaterThan(11);
  });
  it("each result says which currency it is in", () => {
    const items = engine.searchBusinesses(snap, { fx: fx("KES") }, Date.now()).items;
    expect(items.map((i) => [i.name, i.currency, i.fromPriceKes]).sort()).toEqual([["Chicago", "USD", 5000], ["Kenya", "KES", 1500]]);
  });
});
