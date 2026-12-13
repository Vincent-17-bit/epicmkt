import { describe, expect, it } from "vitest";
import { UNTYPED, arrange, filterByType, isAmbiguous, nameKey, pickBest, sameKind, scopeToKind, typeGroups } from "./imageResults.js";

const p = (id, similarity, typeId = null, typeName = null) => ({ id, similarity, typeId, typeName });
const opts = { strong: 0.78, margin: 0.05 };

describe("pickBest", () => {
  it("picks the first result when it is strong and clearly ahead", () => {
    const out = pickBest([p("a", 0.92), p("b", 0.8), p("c", 0.7)], opts);
    expect(out.best.id).toBe("a");
    expect(out.rest.map((r) => r.id)).toEqual(["b", "c"]);
  });
  it("picks a lone strong result", () => {
    expect(pickBest([p("a", 0.8)], opts).rest).toEqual([]);
  });
  it("does not pick when the second is too close", () => {
    expect(pickBest([p("a", 0.9), p("b", 0.88)], opts)).toBeNull();
  });
  it("respects the margin it is given", () => {
    expect(pickBest([p("a", 0.9), p("b", 0.85)], { strong: 0.78, margin: 0.05 + 1e-9 })).toBeNull();
    expect(pickBest([p("a", 0.9), p("b", 0.8)], opts)).not.toBeNull();
  });
  it("does not pick a weak first result however far ahead", () => {
    expect(pickBest([p("a", 0.74), p("b", 0.5)], opts)).toBeNull();
  });
  it("handles no results", () => {
    expect(pickBest([], opts)).toBeNull();
  });
});

describe("typeGroups", () => {
  it("groups by product type, biggest first, with untyped as Other", () => {
    const out = typeGroups([p("a", 0.9, "bottle", "Bottles"), p("b", 0.8, "bottle", "Bottles"), p("c", 0.7, "shirt", "Shirts"), p("d", 0.6)]);
    expect(out).toEqual([
      { id: "bottle", name: "Bottles", count: 2 },
      { id: "shirt", name: "Shirts", count: 1 },
      { id: UNTYPED, name: "Other", count: 1 }
    ]);
  });
  it("returns nothing when every result is the same group or none is typed", () => {
    expect(typeGroups([p("a", 0.9, "bottle", "Bottles"), p("b", 0.8, "bottle", "Bottles")])).toEqual([]);
    expect(typeGroups([p("a", 0.9), p("b", 0.8)])).toEqual([]);
    expect(typeGroups([])).toEqual([]);
  });
});

describe("filterByType", () => {
  const list = [p("a", 0.9, "bottle", "Bottles"), p("b", 0.8), p("c", 0.7, "shirt", "Shirts")];
  it("keeps everything with no type chosen", () => {
    expect(filterByType(list, null)).toBe(list);
  });
  it("keeps one type, or the untyped group", () => {
    expect(filterByType(list, "bottle").map((r) => r.id)).toEqual(["a"]);
    expect(filterByType(list, UNTYPED).map((r) => r.id)).toEqual(["b"]);
  });
});

const named = (id, name, similarity = 0) => ({ id, name, similarity });

describe("nameKey", () => {
  it("keeps the words that name the product and drops sizes, colours, numbers and filler", () => {
    expect([...nameKey("Steel Water Bottle 1L - Black (Large) with Lid")].sort()).toEqual(["bottle", "lid", "steel", "water"]);
  });
  it("folds case, accents and plurals", () => {
    expect([...nameKey("Café Mugs")].sort()).toEqual(["cafe", "mug"]);
    expect([...nameKey("Glass")]).toEqual(["glass"]);
  });
  it("is empty when nothing is left", () => {
    expect(nameKey("500ml Red XL").size).toBe(0);
    expect(nameKey(null).size).toBe(0);
  });
});

describe("sameKind", () => {
  const catalog = [
    named("w1", "Water Bottle"),
    named("w2", "Insulated Water Bottle 750ml Blue"),
    named("w3", "Sports Water Bottles"),
    named("f1", "Flask"),
    named("p1", "Obama Smoothline Pen"),
    named("p2", "Obama Smoothline Pen (Blue, Pack of 10)"),
    named("p3", "Ballpoint Pen"),
    named("p4", "Obama Gel Pen")
  ];
  it("returns every product whose name contains the best match's name", () => {
    expect(sameKind(named("w1", "Water Bottle"), catalog).map((p) => p.id)).toEqual(["w2", "w3"]);
  });
  it("returns only that exact pen for a specific product name", () => {
    expect(sameKind(named("p1", "Obama Smoothline Pen"), catalog).map((p) => p.id)).toEqual(["p2"]);
  });
  it("never includes the best match itself and returns nothing for an empty name", () => {
    expect(sameKind(named("w1", "Water Bottle"), catalog).some((p) => p.id === "w1")).toBe(false);
    expect(sameKind(named("x", "500ml"), catalog)).toEqual([]);
  });
});

describe("scopeToKind", () => {
  const lead = { best: named("p1", "Obama Smoothline Pen", 0.95), rest: [named("p3", "Ballpoint Pen", 0.8), named("p2", "Obama Smoothline Pen Blue", 0.7)] };
  const catalog = [named("p1", "Obama Smoothline Pen"), named("p2", "Obama Smoothline Pen Blue"), named("p5", "Obama Smoothline Pen Red"), named("p3", "Ballpoint Pen")];
  it("keeps only same-name products, using the search similarity where there is one", () => {
    const out = scopeToKind(lead, lead.rest, catalog);
    expect(out.map((p) => [p.id, p.similarity])).toEqual([["p2", 0.7], ["p5", 0]]);
  });
  it("falls back to the search results with no catalogue or no usable name", () => {
    expect(scopeToKind(lead, lead.rest, null)).toBe(lead.rest);
    expect(scopeToKind({ best: named("x", "500ml"), rest: lead.rest }, lead.rest, catalog)).toBe(lead.rest);
  });
  it("returns nothing when no other product shares the name", () => {
    expect(scopeToKind({ best: named("z", "Unique Thing"), rest: lead.rest }, lead.rest, [named("z", "Unique Thing"), named("p3", "Ballpoint Pen")])).toEqual([]);
  });
});

const sib = (id, name, similarity, restricted = false) => ({ id, name, similarity, restricted });

describe("isAmbiguous", () => {
  it("flags near siblings that differ only by size, colour or material", () => {
    expect(isAmbiguous([sib("a", "Cotton Tee Red", 0.9), sib("b", "Cotton Tee Blue", 0.86)], { margin: 0.05 })).toBe(true);
    expect(isAmbiguous([sib("a", "Tee Large", 0.9), sib("b", "Tee Small", 0.85)], { margin: 0.05 })).toBe(true);
  });
  it("ignores unrelated or far siblings and identical names", () => {
    expect(isAmbiguous([sib("a", "Steel Bottle", 0.9), sib("b", "Ceramic Mug", 0.89)], { margin: 0.05 })).toBe(false);
    expect(isAmbiguous([sib("a", "Tee Red", 0.95), sib("b", "Tee Blue", 0.7)], { margin: 0.05 })).toBe(false);
    expect(isAmbiguous([sib("a", "Tee", 0.9), sib("b", "Tee", 0.89)], { margin: 0.05 })).toBe(false);
    expect(isAmbiguous([], { margin: 0.05 })).toBe(false);
  });
});

describe("arrange", () => {
  const opts = { strong: 0.78, margin: 0.05 };
  it("gives a best match when clearly ahead and unambiguous", () => {
    const out = arrange([sib("a", "Steel Bottle", 0.95), sib("b", "Ceramic Mug", 0.7)], opts);
    expect(out.lead.best.id).toBe("a");
    expect(out.restricted).toEqual([]);
  });
  it("never gives a best match when the top result is restricted", () => {
    const out = arrange([sib("a", "Vitamin C", 0.95, true), sib("b", "Ceramic Mug", 0.7)], opts);
    expect(out.lead).toBeNull();
    expect(out.restricted.map((p) => p.id)).toEqual(["a"]);
    expect(out.open.map((p) => p.id)).toEqual(["b"]);
  });
  it("keeps restricted items out of the best match tile and the name-scoped list", () => {
    const catalog = () => [sib("a", "Pen Black", 0), sib("c", "Pen Blue", 0), sib("r", "Pen Tablet", 0)];
    const out = arrange([sib("a", "Pen Black", 0.95), sib("r", "Pen Tablet", 0.8, true)], { ...opts, catalog });
    expect(out.lead.best.id).toBe("a");
    expect(out.lead.rest).toEqual([]);
    expect(out.open.map((p) => p.id)).toEqual(["c"]);
    expect(out.restricted.map((p) => p.id)).toEqual(["r"]);
  });
  it("does not narrow by name when only restricted items would be listed", () => {
    const out = arrange([sib("r", "Syrup", 0.95, true), sib("s", "Syrup Cherry", 0.9, true)], opts);
    expect(out.lead).toBeNull();
    expect(out.open).toEqual([]);
    expect(out.restricted).toHaveLength(2);
  });
  it("lists options without a best match when variants of one product compete", () => {
    const out = arrange([sib("a", "Cotton Tee Red", 0.95), sib("b", "Cotton Tee Blue", 0.91)], opts);
    expect(out.lead).toBeNull();
    expect(out.open.map((p) => p.id)).toEqual(["a", "b"]);
  });
  it("lists variants when a sibling is within twice the margin even if pickBest would pass", () => {
    const out = arrange([sib("a", "Tee Large", 0.95), sib("b", "Tee Small", 0.86)], opts);
    expect(out.lead).toBeNull();
  });
  it("handles nothing found", () => {
    expect(arrange([], opts)).toEqual({ lead: null, open: [], restricted: [] });
  });
});
