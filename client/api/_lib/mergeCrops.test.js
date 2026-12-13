import { describe, expect, it } from "vitest";
import { CROP_PENALTY, mergeCrops } from "./mergeCrops.js";

const r = (id, similarity, extra = {}) => ({ id, similarity, ...extra });

describe("mergeCrops", () => {
  it("returns the full-image results when there are no crops", () => {
    expect(mergeCrops([r("a", 0.9), r("b", 0.8)], [])).toEqual([r("a", 0.9), r("b", 0.8)]);
  });
  it("scores a product by its best crop, less a small penalty", () => {
    const out = mergeCrops([r("a", 0.7)], [[r("a", 0.95)]]);
    expect(out[0].similarity).toBeCloseTo(0.95 - CROP_PENALTY);
  });
  it("lets the full image win a tie against a crop of the same product", () => {
    const out = mergeCrops([r("a", 0.9)], [[r("a", 0.9)]]);
    expect(out[0].similarity).toBe(0.9);
  });
  it("lets the full image win a tie between products", () => {
    const out = mergeCrops([r("a", 0.9)], [[r("b", 0.9)]]);
    expect(out.map((x) => x.id)).toEqual(["a", "b"]);
  });
  it("finds a product only a crop saw, and drops it under the floor after the penalty", () => {
    const out = mergeCrops([r("a", 0.9)], [[r("b", 0.95), r("c", 0.71)]], { floor: 0.7 });
    expect(out.map((x) => x.id)).toEqual(["b", "a"]);
  });
  it("keeps the fields of the full-image row when it wins", () => {
    const out = mergeCrops([r("a", 0.9, { restricted: true, typeId: "t" })], [[r("a", 0.8, { restricted: false })]]);
    expect(out[0]).toMatchObject({ restricted: true, typeId: "t" });
  });
  it("sorts by the merged score", () => {
    const out = mergeCrops([r("a", 0.7), r("b", 0.8)], [[r("a", 0.95)]]);
    expect(out.map((x) => x.id)).toEqual(["a", "b"]);
  });
});
