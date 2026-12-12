import { describe, expect, it } from "vitest";
import { UNTYPED, filterByType, pickBest, typeGroups } from "./imageResults.js";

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
