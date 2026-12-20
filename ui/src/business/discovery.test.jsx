import { describe, expect, it } from "vitest";
import { EMPTY_FILTERS, NEW_DAYS, applyServiceFilters, brandsOf, buildFacets, featuredRows, isNew, sortOptions, countActive, tidyLabel } from "./serviceFilters.js";
import { cardItemOf } from "./cardItem.js";

const NOW = Date.parse("2026-12-09T00:00:00Z");
const day = (n) => new Date(NOW - n * 86400000).toISOString();
const item = (id, over = {}) => ({ id, name: `Item ${id}`, priceKes: 100, availability: "available", createdAt: day(100), views: 0, ...over });

describe("new arrivals", () => {
  it("counts an item created within the window as new", () => {
    expect(NEW_DAYS).toBe(14);
    expect(isNew(item("a", { createdAt: day(0) }), NOW)).toBe(true);
    expect(isNew(item("a", { createdAt: day(14) }), NOW)).toBe(true);
    expect(isNew(item("a", { createdAt: day(15) }), NOW)).toBe(false);
  });

  it("is never new without a usable date", () => {
    expect(isNew(item("a", { createdAt: undefined }), NOW)).toBe(false);
    expect(isNew(item("a", { createdAt: "nonsense" }), NOW)).toBe(false);
    expect(isNew(item("a", { createdAt: new Date(NOW + 5 * 86400000).toISOString() }), NOW)).toBe(false);
  });
});

describe("featured rows", () => {
  const many = Array.from({ length: 10 }, (_, i) => item(`p${i}`, { views: 100 - i, createdAt: day(i) }));

  it("builds New arrivals from the created date (up to 12) and Popular from views (6)", () => {
    const rows = featuredRows(many, NOW);
    expect(rows.map((r) => r.id)).toEqual(["new", "popular"]);
    expect(rows[0].items.map((s) => s.id)).toEqual(many.map((s) => s.id));
    expect(rows[1].items.map((s) => s.id)).toEqual(["p0", "p1", "p2", "p3", "p4", "p5"]);
  });

  it("orders New newest first and Popular by most views", () => {
    const shuffled = [item("a", { views: 5, createdAt: day(3) }), item("b", { views: 50, createdAt: day(1) }), item("c", { views: 20, createdAt: day(2) })];
    const rows = featuredRows(shuffled, NOW);
    expect(rows.find((r) => r.id === "popular").items.map((s) => s.id)).toEqual(["b", "c", "a"]);
    expect(rows.find((r) => r.id === "new").items.map((s) => s.id)).toEqual(["b", "c", "a"]);
  });

  it("shows New arrivals for even one new item, and Popular from two viewed products", () => {
    const few = [item("a", { views: 9, createdAt: day(1) }), item("b", { views: 8, createdAt: day(2) }), item("c", { views: 0, createdAt: day(60) })];
    expect(featuredRows(few, NOW).map((r) => r.id)).toEqual(["new", "popular"]);
    expect(featuredRows([item("a", { views: 9, createdAt: day(1) }), item("b", { views: 0, createdAt: day(60) }), item("c", { views: 0, createdAt: day(70) })], NOW).map((r) => r.id)).toEqual(["new"]);
    const one = [item("a", { createdAt: day(1) }), item("b", { createdAt: day(60) }), item("c", { createdAt: day(70) })];
    expect(featuredRows(one, NOW).map((r) => [r.id, r.items.length])).toEqual([["new", 1]]);
  });

  it("falls back to the latest products when nothing is new, but only with 3 dated items", () => {
    const old = [item("a", { createdAt: day(40) }), item("b", { createdAt: day(30) }), item("c", { createdAt: day(90) })];
    const rows = featuredRows(old, NOW);
    expect(rows.map((r) => r.id)).toEqual(["latest"]);
    expect(rows[0].items.map((s) => s.id)).toEqual(["b", "a", "c"]);
    expect(featuredRows(old.slice(0, 2), NOW)).toEqual([]);
  });

  it("ignores items with no views for Popular", () => {
    const none = Array.from({ length: 5 }, (_, i) => item(`n${i}`, { views: 0 }));
    expect(featuredRows(none, NOW).map((r) => r.id)).not.toContain("popular");
  });

  it("returns nothing for no items", () => {
    expect(featuredRows([], NOW)).toEqual([]);
  });
});

describe("sort", () => {
  it("offers Relevance only while a search is active", () => {
    expect(sortOptions(false).map((o) => o.value)).toEqual(["newest", "popular", "price_asc", "price_desc"]);
    expect(sortOptions(true).map((o) => o.value)).toEqual(["relevance", "newest", "popular", "price_asc", "price_desc"]);
  });

  const list = [
    item("a", { priceKes: 300, views: 1, createdAt: day(5) }),
    item("b", { priceKes: 100, views: 9, createdAt: day(1) }),
    item("c", { priceKes: 200, views: 5, createdAt: day(3) }),
    item("d", { priceKes: null, views: 7, createdAt: day(2) })
  ];
  const ids = (sort, searching = false) => applyServiceFilters(list, { ...EMPTY_FILTERS, sort }, { now: NOW, searching }).map((s) => s.id);

  it("sorts newest, popular and by price, unpriced last", () => {
    expect(ids("newest")).toEqual(["b", "d", "c", "a"]);
    expect(ids("popular")).toEqual(["b", "d", "c", "a"]);
    expect(ids("price_asc")).toEqual(["b", "c", "a", "d"]);
    expect(ids("price_desc")).toEqual(["a", "c", "b", "d"]);
  });

  it("keeps the ranked order for relevance while searching", () => {
    expect(ids("relevance", true)).toEqual(["a", "b", "c", "d"]);
    expect(ids("", true)).toEqual(["a", "b", "c", "d"]);
  });

  it("falls back to newest when relevance is asked for without a search", () => {
    expect(ids("relevance", false)).toEqual(["b", "d", "c", "a"]);
    expect(ids("", false)).toEqual(["b", "d", "c", "a"]);
  });

  it("does not change the list it was given", () => {
    ids("price_desc");
    expect(list.map((s) => s.id)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("filters", () => {
  const list = [
    item("a", { brand: "Nova", section: "Living Room", priceKes: 100, offer: { id: 1 }, createdAt: day(2) }),
    item("b", { brand: "Comfy", section: "Office", priceKes: 500, createdAt: day(40) }),
    item("c", { brand: "Nova", section: "Office", priceKes: 900, createdAt: day(3) })
  ];
  const run = (f) => applyServiceFilters(list, { ...EMPTY_FILTERS, sort: "price_asc", ...f }, { now: NOW }).map((s) => s.id);

  it("filters by category, brands, offer, new arrivals and price on their own", () => {
    expect(run({ section: "Office" })).toEqual(["b", "c"]);
    expect(run({ brands: ["Nova"] })).toEqual(["a", "c"]);
    expect(run({ brands: ["Nova", "Comfy"] })).toEqual(["a", "b", "c"]);
    expect(run({ offer: true })).toEqual(["a"]);
    expect(run({ fresh: true })).toEqual(["a", "c"]);
    expect(run({ min: "200", max: "600" })).toEqual(["b"]);
    expect(run({ min: "600", max: "200" })).toEqual(["b"]);
  });

  it("combines filters", () => {
    expect(run({ section: "Office", brands: ["Nova"] })).toEqual(["c"]);
    expect(run({ fresh: true, min: "500" })).toEqual(["c"]);
    expect(run({ offer: true, section: "Office" })).toEqual([]);
  });

  it("counts applied filters without the sort", () => {
    expect(countActive(EMPTY_FILTERS)).toBe(0);
    expect(countActive({ ...EMPTY_FILTERS, sort: "popular" })).toBe(0);
    expect(countActive({ ...EMPTY_FILTERS, dept: "d", section: "x", brands: ["a", "b"], offer: true, fresh: true, min: "1", max: "2" })).toBe(8);
  });

  it("builds facets from what the shop holds, with brand counts and a new-arrivals flag", () => {
    const f = buildFacets(list, NOW);
    expect(f.brands).toEqual([{ name: "Comfy", count: 1 }, { name: "Nova", count: 2 }]);
    expect(f.offers).toBe(true);
    expect(f.fresh).toBe(true);
    expect(f.price).toEqual({ min: 100, max: 900 });
    expect(f.sections).toEqual(["Living Room", "Office"]);
    expect(f.sectionCounts).toEqual({ "Living Room": 1, Office: 2 });
  });

  it("leaves out facets the shop has no data for", () => {
    const f = buildFacets([item("a"), item("b")], NOW);
    expect(f.brands).toEqual([]);
    expect(f.offers).toBe(false);
    expect(f.fresh).toBe(false);
    expect(f.price).toBeNull();
  });
});

describe("brands held as one comma-joined seller string", () => {
  const mk = (id, brand) => ({ id, name: id, brand, priceKes: 1 });

  it("splits them, merges case, and counts each brand once per item", () => {
    expect(brandsOf(mk("a", "Superfoam, MoKo , Dr.Mattress,, moko"))).toEqual(["Superfoam", "MoKo", "Dr.Mattress"]);
    expect(brandsOf(mk("a", null))).toEqual([]);
    const f = buildFacets([mk("a", "Superfoam, MoKo"), mk("b", "moko"), mk("c", "Bobmil")]);
    expect(f.brands).toEqual([{ name: "Bobmil", count: 1 }, { name: "MoKo", count: 2 }, { name: "Superfoam", count: 1 }]);
  });

  it("matches an item on any one of its brands without caring about case", () => {
    const list = [mk("a", "Superfoam, MoKo"), mk("b", "Bobmil")];
    expect(applyServiceFilters(list, { ...EMPTY_FILTERS, brands: ["moko"] }).map((s) => s.id)).toEqual(["a"]);
  });

  it("shows a lowercase category in sentence case and leaves the rest alone", () => {
    expect(tidyLabel("cookies")).toBe("Cookies");
    expect(tidyLabel("  living   room ")).toBe("Living room");
    expect(tidyLabel("TVs")).toBe("TVs");
  });
});

describe("cardItemOf", () => {
  it("gives a store item the shape the home card reads", () => {
    const card = cardItemOf({ id: "a", name: "A", priceKes: 250, imageUrl: "https://x/y.jpg" }, { id: "b1", slug: "shop", name: "Shop", categoryId: "c" });
    expect(card.pricing).toEqual({ regularPrice: 250, salePrice: 250, savings: 0, discountPercent: 0 });
    expect(card.businessSlug).toBe("shop");
    expect(card.business.name).toBe("Shop");
    expect(cardItemOf({ id: "x", name: "X" }).pricing).toBeNull();
  });
});
