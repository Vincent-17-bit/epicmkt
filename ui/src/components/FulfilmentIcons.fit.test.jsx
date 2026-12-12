import { describe, expect, it } from "vitest";
import { chooseLevels } from "./FulfilmentIcons.jsx";

// [icon only, short word, full words] widths in px, like the real pills
const dispatch = [24, 78, 118];
const overseas = [24, 80, 128];
const pickup = [24, 62, 76];
const GAP = 5;

describe("chooseLevels: every way always shown, as much of its words as fit", () => {
  it("spells out all three when the card is wide", () => {
    expect(chooseLevels([dispatch, overseas, pickup], 400, GAP)).toEqual([2, 2, 2]);
  });

  it("falls back to the icon for the ways that do not fit, keeping the first ones' words", () => {
    // 118 + 5 + 24 + 5 + 24 = 176: full first, then the two others as icons
    expect(chooseLevels([dispatch, overseas, pickup], 180, GAP)).toEqual([2, 0, 0]);
  });

  it("never drops a way: even a very narrow card keeps all three as icons", () => {
    const levels = chooseLevels([dispatch, overseas, pickup], 90, GAP);
    expect(levels).toHaveLength(3);
    expect(levels).toEqual([0, 0, 0]);
  });

  it("uses the short word before giving up the words altogether", () => {
    // short(78) + 5 + 24 + 5 + 24 = 136
    expect(chooseLevels([dispatch, overseas, pickup], 140, GAP)).toEqual([1, 0, 0]);
  });

  it("a later way never shows more words than the one before it", () => {
    for (let room = 60; room <= 460; room += 1) {
      const levels = chooseLevels([dispatch, overseas, pickup], room, GAP);
      for (let i = 1; i < levels.length; i += 1) expect(levels[i]).toBeLessThanOrEqual(levels[i - 1]);
    }
  });

  it("a single way takes the whole room it needs", () => {
    expect(chooseLevels([dispatch], 124, GAP)).toEqual([2]);
    expect(chooseLevels([dispatch], 100, GAP)).toEqual([1]);
    expect(chooseLevels([dispatch], 60, GAP)).toEqual([0]);
  });

  it("an unmeasured (zero-width) row falls back to icons", () => {
    expect(chooseLevels([dispatch, pickup], 0, GAP)).toEqual([0, 0]);
  });

  it("the chosen widths never exceed the room, whenever the icons themselves fit", () => {
    const ways = [dispatch, overseas, pickup];
    for (let room = 90; room <= 460; room += 1) {
      const levels = chooseLevels(ways, room, GAP);
      const total = levels.reduce((sum, level, i) => sum + ways[i][level], 0) + GAP * (ways.length - 1);
      expect(total).toBeLessThanOrEqual(room + 0.5);
    }
  });
});
