import { afterEach, describe, expect, it, vi } from "vitest";
import { pictureMode, wrap } from "./orderCard.js";

const measure = (s) => s.length;
const device = (coarse, extra) => {
  vi.stubGlobal("matchMedia", () => ({ matches: coarse }));
  window.matchMedia = () => ({ matches: coarse });
  vi.stubGlobal("navigator", extra);
};

describe("order picture", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("wraps a name onto two lines and marks what is left over", () => {
    expect(wrap("one two three", 8, 2, measure)).toEqual(["one two", "three"]);
    expect(wrap("one two three four five", 8, 2, measure)).toEqual(["one two", "three…"]);
    expect(wrap("abcdefghij", 5, 1, measure)).toEqual(["abcd…"]);
    expect(wrap("", 5, 2, measure)).toEqual([]);
  });

  it("shares on a phone that can, copies on a computer that can, else leaves the link alone", () => {
    device(true, { canShare: () => true });
    expect(pictureMode()).toBe("share");
    device(true, {});
    expect(pictureMode()).toBeNull();
    device(false, { clipboard: { write: () => {} } });
    vi.stubGlobal("ClipboardItem", class {});
    expect(pictureMode()).toBe("copy");
    device(false, {});
    expect(pictureMode()).toBeNull();
  });
});
