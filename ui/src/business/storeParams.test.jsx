import { describe, expect, it } from "vitest";
import { EMPTY_FILTERS } from "./serviceFilters.js";
import { EMPTY_STORE, activeChips, parseStore, removeChip, writeStore } from "./storeParams.js";

const parse = (qs) => parseStore(new URLSearchParams(qs));

describe("store address state", () => {
  it("reads nothing as the empty state", () => {
    expect(parse("")).toEqual(EMPTY_STORE);
    expect(EMPTY_STORE.filters).toEqual(EMPTY_FILTERS);
  });

  it("reads keyword, sort, department, category, brands, price, offer, new arrivals and page", () => {
    const got = parse("k=couch&s=price-asc&i=abc&cat=Living%20Room&brand=Nova&brand=Comfy&low-price=500&high-price=9000&offer=1&new=1&page=3");
    expect(got.query).toBe("couch");
    expect(got.page).toBe(3);
    expect(got.filters).toEqual({ dept: "abc", section: "Living Room", brands: ["Nova", "Comfy"], offer: true, fresh: true, min: "500", max: "9000", sort: "price_asc" });
  });

  it("maps every sort word", () => {
    expect(parse("s=relevance").filters.sort).toBe("relevance");
    expect(parse("s=date-desc").filters.sort).toBe("newest");
    expect(parse("s=popular").filters.sort).toBe("popular");
    expect(parse("s=price-asc").filters.sort).toBe("price_asc");
    expect(parse("s=price-desc").filters.sort).toBe("price_desc");
  });

  it("drops anything it cannot trust", () => {
    const got = parse("s=bogus&low-price=-5&high-price=abc&page=0&offer=yes&new=2&k=%20%20");
    expect(got).toEqual(EMPTY_STORE);
    expect(parse("page=x").page).toBe(1);
  });

  it("keeps the keyword to a sane length", () => {
    expect(parse(`k=${"a".repeat(500)}`).query).toHaveLength(80);
  });

  it("writes only what is set and leaves other parameters alone", () => {
    const base = new URLSearchParams("item=42&section=s1");
    const out = writeStore(base, { query: "couch", filters: { ...EMPTY_FILTERS, sort: "price_desc", brands: ["Nova"], min: "100" }, page: 2 });
    expect(out.get("item")).toBe("42");
    expect(out.get("section")).toBe("s1");
    expect(out.get("k")).toBe("couch");
    expect(out.get("s")).toBe("price-desc");
    expect(out.getAll("brand")).toEqual(["Nova"]);
    expect(out.get("low-price")).toBe("100");
    expect(out.get("page")).toBe("2");
    expect(out.has("high-price")).toBe(false);
    expect(out.has("offer")).toBe(false);
  });

  it("removes its own parameters when the state is empty", () => {
    const base = new URLSearchParams("k=a&s=popular&brand=X&offer=1&new=1&low-price=1&high-price=2&i=d&cat=c&page=2&item=7");
    const out = writeStore(base, EMPTY_STORE);
    expect([...out.keys()]).toEqual(["item"]);
  });

  it("round trips", () => {
    const state = { query: "tv stand", page: 4, filters: { dept: "d1", section: "TVs", brands: ["A B", "C&D"], offer: true, fresh: true, min: "10", max: "20", sort: "popular" } };
    expect(parseStore(writeStore(new URLSearchParams(), state))).toEqual(state);
  });

  it("does not write page 1", () => {
    expect(writeStore(new URLSearchParams(), { ...EMPTY_STORE, page: 1 }).has("page")).toBe(false);
  });
});

describe("active filter chips", () => {
  const departments = [{ id: "d1", name: "Furniture" }, { id: null, name: "Other" }];
  const state = { query: "", page: 1, filters: { dept: "d1", section: "Living Room", brands: ["Nova", "Comfy"], offer: true, fresh: true, min: "100", max: "900", sort: "price_asc" } };

  it("lists one chip per applied filter, never the sort", () => {
    const chips = activeChips(state.filters, departments);
    expect(chips.map((c) => c.label)).toEqual(["Furniture", "Living Room", "Nova", "Comfy", "KSh 100 to 900", "On offer", "New arrivals"]);
  });

  it("words one-sided price ranges", () => {
    expect(activeChips({ ...EMPTY_FILTERS, min: "100" }, []).map((c) => c.label)).toEqual(["KSh 100 and over"]);
    expect(activeChips({ ...EMPTY_FILTERS, max: "900" }, []).map((c) => c.label)).toEqual(["Up to KSh 900"]);
  });

  it("removes exactly the chip asked for and keeps the rest and the sort", () => {
    const chips = activeChips(state.filters, departments);
    const brand = chips.find((c) => c.label === "Nova");
    expect(removeChip(state.filters, brand).brands).toEqual(["Comfy"]);
    expect(removeChip(state.filters, brand).sort).toBe("price_asc");
    const price = chips.find((c) => c.kind === "price");
    expect(removeChip(state.filters, price)).toMatchObject({ min: "", max: "" });
    expect(removeChip(state.filters, chips[0]).dept).toBe("");
  });

  it("has no chips when nothing is applied", () => {
    expect(activeChips(EMPTY_FILTERS, [])).toEqual([]);
  });
});
