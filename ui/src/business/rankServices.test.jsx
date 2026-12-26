import { beforeAll, describe, expect, it } from "vitest";
import { loadSearchEngine, rankServices } from "./serviceFilters.js";

const item = (id, name, over = {}) => ({ id, name, priceKes: 1000, section: "General", availability: "available", ...over });
const shop = [
  item("sofa", "3 Seater Fabric Sofa", { section: "Living Room" }),
  item("tv", "Samsung 55 inch 4K Smart TV", { brand: "Samsung", section: "TVs" }),
  item("case", "iPhone 13 Silicone Case", { section: "Phone Accessories" }),
  item("fridge", "Hisense Fridge 200L", { brand: "Hisense" }),
  item("bread", "White Bread 400g", { section: "Groceries" })
];
const ids = (list) => list.map((s) => s.id);

beforeAll(() => loadSearchEngine());

describe("rankServices", () => {
  it("matches plain words before the search engine has arrived", async () => {
    const { searchServices } = await import("./serviceFilters.js");
    expect(ids(searchServices(shop, "samsung"))).toEqual(["tv"]);
  });

  it("finds a sofa for couch", () => {
    expect(ids(rankServices(shop, "couch"))[0]).toBe("sofa");
  });

  it("finds a product despite a typo", () => {
    expect(ids(rankServices(shop, "ipone case"))[0]).toBe("case");
    expect(ids(rankServices(shop, "fridje"))[0]).toBe("fridge");
  });

  it("finds by brand", () => {
    expect(ids(rankServices(shop, "samsung"))).toEqual(["tv"]);
  });

  it("returns nothing for an unrelated word", () => {
    expect(rankServices(shop, "helicopter")).toEqual([]);
  });

  it("returns every item, in order, for an empty query", () => {
    expect(ids(rankServices(shop, "  "))).toEqual(ids(shop));
  });

  it("returns the shop's own items, not copies", () => {
    expect(rankServices(shop, "bread")[0]).toBe(shop[4]);
  });

  it("falls back to a plain text match when the ranking fails", () => {
    const broken = () => {
      throw new Error("down");
    };
    expect(ids(rankServices(shop, "bread", { rank: broken }))).toEqual(["bread"]);
    expect(rankServices(shop, "couch", { rank: broken })).toEqual([]);
  });
});
