import { beforeEach, describe, expect, it, vi } from "vitest";
import { addViewed, clearViewed, getViewed, subscribeViewed } from "./recentlyViewed.js";

describe("recently viewed", () => {
  beforeEach(() => localStorage.clear());

  it("lists the newest first and keeps each item once", () => {
    addViewed("a");
    addViewed("b");
    addViewed("a");
    expect(getViewed()).toEqual(["a", "b"]);
  });

  it("keeps at most 24", () => {
    for (let i = 0; i < 40; i++) addViewed(`i${i}`);
    expect(getViewed()).toHaveLength(24);
    expect(getViewed()[0]).toBe("i39");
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

  it("clears the list and tells listeners", () => {
    addViewed("a");
    const fn = vi.fn();
    const off = subscribeViewed(fn);
    clearViewed();
    off();
    expect(getViewed()).toEqual([]);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("follows changes made in another tab", () => {
    const fn = vi.fn();
    const off = subscribeViewed(fn);
    window.dispatchEvent(new StorageEvent("storage", { key: "epicmkt.recent.v1" }));
    window.dispatchEvent(new StorageEvent("storage", { key: "other" }));
    off();
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
