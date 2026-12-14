import { describe, expect, it } from "vitest";
import { getCountries, getTowns, searchBusinesses } from "./engine.js";

const shop = (id, country, town, county) => ({
  id, slug: id, name: id, tagline: "", description: "", categoryId: "c", county, country, area: town, townSlug: town.toLowerCase(),
  createdAt: "", search: [], nameKey: id, open24: false, opensSunday: false, rating: 0, reviewCount: 0, plan: "standard", verified: false, tags: [], hours: {}, flashEnds: [], offerEnds: [], offerCount: 0
});
const snap = { businesses: [shop("a", "UG", "Kampala", "Central"), shop("b", "UG", "Jinja", "Eastern"), shop("c", "KE", "Nairobi", "Nairobi"), shop("d", "", "Lima", "")], categories: new Map(), categoryList: [] };

describe("browse by country", () => {
  it("lists the countries that have shops, busiest first", () => {
    expect(getCountries(snap)).toEqual([{ code: "UG", count: 2 }, { code: "KE", count: 1 }]);
  });
  it("keeps the country on each town", () => {
    expect(getTowns(snap).find((t) => t.slug === "kampala").country).toBe("UG");
  });
  it("filters search by country, in any letter case", () => {
    const names = (p) => searchBusinesses(snap, { sort: "newest", ...p }).items?.map((b) => b.id) ?? searchBusinesses(snap, { sort: "newest", ...p }).results?.map((b) => b.id);
    expect(names({ country: "ug" }).sort()).toEqual(["a", "b"]);
    expect(names({ country: "KE" })).toEqual(["c"]);
  });
});
