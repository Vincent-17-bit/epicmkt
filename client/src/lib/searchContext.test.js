import { beforeEach, describe, expect, it } from "vitest";
import { scrubPayload } from "@epicmkt/backend";
import {
  CONTEXT_MAX_AGE_MS, contactContext, isLoggableQuery, newSearchId, openPayload, readContext, rememberOpen, searchPayload
} from "./searchContext.js";

beforeEach(() => window.sessionStorage.clear());

describe("searchId", () => {
  it("is short, url-safe and random per search", () => {
    const a = newSearchId();
    const b = newSearchId();
    expect(a).toMatch(/^[a-z0-9]{8,12}$/);
    expect(a).not.toBe(b);
  });
});

describe("what is worth logging", () => {
  it("nothing for an empty or blank query", () => {
    for (const q of ["", "   ", undefined, null]) {
      expect(isLoggableQuery(q)).toBe(false);
      expect(searchPayload({ q, resultCount: 3, page: 1, sort: "featured", searchId: "abc12345" })).toBeNull();
      expect(openPayload({ q, itemId: "i1", position: 1, resultCount: 3, page: 1, searchId: "abc12345" })).toBeNull();
    }
  });
  it("nothing for a query that is a phone number, an email or a coordinate pair", () => {
    for (const q of ["0712 345 678", "+254712345678", "me@example.com", "-0.0917, 34.7680"]) expect(isLoggableQuery(q)).toBe(false);
    expect(isLoggableQuery("iphone 13 case")).toBe(true);
    expect(isLoggableQuery("2 seater sofa 45000")).toBe(true);
  });
});

describe("product_search payload", () => {
  it("carries query, result count, page, sort and the searchId; corrected only when the words were mended", () => {
    const p = searchPayload({ q: "  iphone  ", resultCount: 12, page: 1, sort: "featured", searchId: "abc12345", corrected: null });
    expect(p).toEqual({ q: "iphone", resultCount: 12, page: 1, sort: "featured", searchId: "abc12345" });
    const c = searchPayload({ q: "ipone", resultCount: 4, page: 1, sort: "featured", searchId: "abc12345", corrected: "iphone", shown: ["a", "b"] });
    expect(c.corrected).toBe("iphone");
    expect(c.shown).toEqual(["a", "b"]);
  });
  it("caps the query at 80 characters and the shown ids at 48", () => {
    const p = searchPayload({ q: "x".repeat(200), resultCount: 1, page: 1, sort: "featured", searchId: "abc12345", shown: Array.from({ length: 99 }, (_, i) => `id${i}`) });
    expect(p.q).toHaveLength(80);
    expect(p.shown).toHaveLength(48);
  });
  it("survives scrubPayload untouched: no position-like keys", () => {
    const p = searchPayload({ q: "iphone", resultCount: 2, page: 1, sort: "featured", searchId: "abc12345", shown: ["a"] });
    expect(scrubPayload(p)).toEqual(p);
  });
  it("counts are whole, non-negative numbers", () => {
    const p = searchPayload({ q: "tv", resultCount: -5.7, page: 0, sort: "featured", searchId: "abc12345" });
    expect(p.resultCount).toBe(0);
    expect(p.page).toBe(1);
  });
});

describe("product_search_open payload", () => {
  it("carries item, position, query, result count, page and the searchId", () => {
    expect(openPayload({ q: "iphone", itemId: "i1", position: 3, resultCount: 12, page: 2, searchId: "abc12345" })).toEqual({
      itemId: "i1", position: 3, q: "iphone", resultCount: 12, page: 2, searchId: "abc12345"
    });
  });
});

describe("carrying the searchId to the item page", () => {
  const open = { q: "iphone", itemId: "i1", position: 3, resultCount: 12, page: 2, searchId: "abc12345" };

  it("remembers the last open and reads it for that item only", () => {
    rememberOpen(open, 1000);
    expect(readContext("i1", 2000)).toMatchObject({ searchId: "abc12345", q: "iphone", position: 3 });
    expect(readContext("i2", 2000)).toBeNull();
  });
  it("forgets it after 30 minutes", () => {
    rememberOpen(open, 1000);
    expect(readContext("i1", 1000 + CONTEXT_MAX_AGE_MS + 1)).toBeNull();
  });
  it("adds only searchId, q and position to item_view / chat_seller_click / visit_store_click", () => {
    rememberOpen(open, 1000);
    expect(contactContext("i1", 2000)).toEqual({ searchId: "abc12345", q: "iphone", position: 3 });
    expect(contactContext("other", 2000)).toEqual({});
  });
  it("a visit that did not come from search carries nothing", () => {
    expect(contactContext("i1", 2000)).toEqual({});
  });
  it("never throws when storage is unavailable", () => {
    const real = window.sessionStorage;
    Object.defineProperty(window, "sessionStorage", { value: { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } }, configurable: true });
    expect(() => rememberOpen(open, 1)).not.toThrow();
    expect(readContext("i1", 2)).toBeNull();
    Object.defineProperty(window, "sessionStorage", { value: real, configurable: true });
  });
});
