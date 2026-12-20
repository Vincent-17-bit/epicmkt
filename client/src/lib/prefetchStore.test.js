import { describe, expect, it } from "vitest";
import { storeSlugOf } from "./prefetchStore.js";

describe("storeSlugOf", () => {
  it("reads a store link", () => {
    expect(storeSlugOf("/b/ironcore-gym")).toBe("ironcore-gym");
    expect(storeSlugOf("/b/ironcore-gym?x=1")).toBe("ironcore-gym");
  });
  it("ignores product pages and other links", () => {
    expect(storeSlugOf("/b/ironcore-gym/i/it1")).toBeNull();
    expect(storeSlugOf("/search")).toBeNull();
    expect(storeSlugOf(null)).toBeNull();
  });
});
