import { describe, expect, it } from "vitest";
import { parseColors, parseHints, rerank } from "./rerank.js";

const hints = { queryTags: ["shoe"], items: [{ id: "a", colors: ["red"], tags: ["bag"] }, { id: "b", colors: ["blue"], tags: ["shoe"] }, { id: "c", colors: ["red"], tags: ["shoe"] }] };
const rows = [{ id: "a", similarity: 0.8 }, { id: "b", similarity: 0.79 }, { id: "c", similarity: 0.7 }, { id: "d", similarity: 0.6 }];

describe("rerank", () => {
  it("lifts a colour match and a tag match, and sorts", () => {
    const out = rerank(rows, parseHints(hints), { colors: ["red"], colorBoost: 0.02, tagBoost: 0.02 });
    expect(out.map((r) => r.id)).toEqual(["a", "b", "c", "d"]);
    expect(out[0].similarity).toBeCloseTo(0.82);
    expect(out[2].similarity).toBeCloseTo(0.74);
  });
  it("lets a tag match overtake a near tie", () => {
    const out = rerank([{ id: "a", similarity: 0.8 }, { id: "b", similarity: 0.79 }], parseHints(hints), { tagBoost: 0.02 });
    expect(out.map((r) => r.id)).toEqual(["b", "a"]);
  });
  it("never goes above 1 and leaves items without attributes alone", () => {
    const out = rerank([{ id: "c", similarity: 0.99 }, { id: "d", similarity: 0.5 }], parseHints(hints), { colors: ["red"], colorBoost: 0.05, tagBoost: 0.05 });
    expect(out[0].similarity).toBe(1);
    expect(out[1]).toEqual({ id: "d", similarity: 0.5 });
  });
  it("does nothing when both boosts are off", () => {
    expect(rerank(rows, parseHints(hints), { colors: ["red"] })).toEqual(rows);
  });
  it("accepts only known colours, three at most", () => {
    expect(parseColors(["red", "teal", "red", 5, "blue", "green", "black"])).toEqual(["red", "blue", "green"]);
    expect(parseColors("red")).toEqual([]);
  });
  it("treats an unexpected answer as no hints", () => {
    expect(parseHints([{ item_id: "x" }])).toEqual({ queryTags: [], items: [] });
    expect(parseHints(null)).toEqual({ queryTags: [], items: [] });
  });
});
