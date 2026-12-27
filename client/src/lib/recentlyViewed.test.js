import { beforeEach, describe, expect, it, vi } from "vitest";
import { addViewed, getViewed, subscribeViewed } from "./recentlyViewed.js";

describe("recently viewed", () => {
  beforeEach(() => localStorage.clear());

  it("lists the newest first and keeps each item once", () => {
    addViewed("a");
    addViewed("b");
    addViewed("a");
    expect(getViewed()).toEqual(["a", "b"]);
  });

  it("keeps at most 20", () => {
    for (let i = 0; i < 30; i++) addViewed(`i${i}`);
    expect(getViewed()).toHaveLength(20);
    expect(getViewed()[0]).toBe("i29");
  });

  it("ignores bad stored data and bad ids", () => {
    localStorage.setItem("epicmkt.recent.v1", "{oops");
    expect(getViewed()).toEqual([]);
    addViewed("");
    addViewed(5);
    expect(getViewed()).toEqual([]);
  });

  it("tells listeners when the list changes", () => {
    const fn = vi.fn();
    const off = subscribeViewed(fn);
    addViewed("a");
    off();
    addViewed("b");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
