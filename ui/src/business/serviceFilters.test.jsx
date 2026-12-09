import { describe, expect, it } from "vitest";
import { productCountOf, productsLabel, searchServices } from "./serviceFilters.js";

const svc = [
  { id: "a", name: "Cut", priceKes: 150, section: "Cuts" },
  { id: "b", name: "Beard", priceKes: 100, section: "Shaves" },
  { id: "c", name: "Dye", priceKes: 200, section: "Treatments", availability: "out_of_stock" },
  { id: "d", name: "Ask", section: "Cuts" }
];

describe("service filters", () => {
  it("searches name, brand, section and tags without case", () => {
    const items = [
      { id: "a", name: "Red Shoe", brand: "Nike", section: "Footwear", tags: ["running"] },
      { id: "b", name: "Cap", section: "Hats" },
      { id: "c", name: "Sock", tags: null }
    ];
    expect(searchServices(items, "nike").map((s) => s.id)).toEqual(["a"]);
    expect(searchServices(items, "HATS").map((s) => s.id)).toEqual(["b"]);
    expect(searchServices(items, "run shoe").map((s) => s.id)).toEqual(["a"]);
    expect(searchServices(items, "  ")).toBe(items);
    expect(searchServices(items, "zzz")).toEqual([]);
  });
  it("counts products from the field, else from listed items", () => {
    expect(productCountOf({ productCount: 195, services: [] })).toBe(195);
    expect(productCountOf({ services: svc })).toBe(3);
    expect(productCountOf({ productCount: -1, services: svc })).toBe(3);
    expect(productCountOf({})).toBe(0);
    expect(productsLabel(1)).toBe("1 product");
    expect(productsLabel(195)).toBe("195 products");
  });
});
