import { describe, expect, it } from "vitest";
import { canonicalQuery, parseRequest } from "../../api/_lib/productParams.js";
import { TILES } from "../data/trendingTiles.js";
import { EMPTY_FILTERS } from "../lib/productFilters.js";
import { countsSummary, facetsSummary, pageOf } from "../lib/productQuery.js";

const product = (id, productTypeId, extra = {}) => ({ id, name: id, productTypeId, createdAt: "2026-01-01T00:00:00Z", brand: id, pricing: { salePrice: 10 }, business: { id: "b", categoryId: "cyber", town: "Embu" }, ...extra });
const catalogue = [
  product("tecno", "phone"),
  product("cake", "cake"),
  product("dell", "laptop"),
  product("sneaker", "shoes"),
  product("gumboot", "shoes-eu"),
  product("untyped", undefined),
  product("sufuria", "new-kitchen-type", { departmentId: "home-kitchen" })
];
const scopeFor = (id) => {
  const tile = TILES.find((x) => x.id === id);
  return { types: tile.types, departments: tile.departments ?? [] };
};
const listed = (id) => pageOf(catalogue, { ...EMPTY_FILTERS, ...scopeFor(id), sort: "name" }).items.map((p) => p.id);

describe("a Trending tile's products", () => {
  it("lists only that kind of product", () => {
    expect(listed("phones")).toEqual(["tecno"]);
    expect(listed("computers")).toEqual(["dell"]);
    expect(listed("shoes")).toEqual(["gumboot", "sneaker"]);
    expect(listed("kitchen")).toEqual(["sufuria"]);
    expect(listed("motors")).toEqual([]);
  });

  it("scopes the totals, filter choices and counts too", () => {
    const filters = { ...EMPTY_FILTERS, ...scopeFor("shoes") };
    expect(pageOf(catalogue, filters)).toMatchObject({ total: 2, catalogTotal: 2 });
    expect(facetsSummary(catalogue, filters).brands.map((b) => b.slug).sort()).toEqual(["gumboot", "sneaker"]);
    expect(countsSummary(catalogue, filters).categories).toEqual([["cyber", 2]]);
  });

  it("carries the scope through the products endpoint's address", () => {
    for (const op of ["page", "counts", "facets"]) {
      const parsed = parseRequest(new URLSearchParams(canonicalQuery(op, { ...EMPTY_FILTERS, ...scopeFor("fashion") })));
      expect(parsed.filters.types).toEqual([...scopeFor("fashion").types].sort());
    }
    expect(parseRequest(new URLSearchParams(canonicalQuery("page", { ...EMPTY_FILTERS, ...scopeFor("kitchen") }))).filters.departments).toEqual(["home-kitchen"]);
  });
});
