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

describe("watchStoreLinks", () => {
  it("starts nothing on its own: no store read and no code load until a shopper points at a link", async () => {
    vi.resetModules();
    const mod = await import("./prefetchStore.js");
    document.body.innerHTML = '<a id="s" href="/b/mama-njeri">Mama</a>';
    const observed = vi.fn();
    vi.stubGlobal("IntersectionObserver", class { observe = observed; unobserve() {} disconnect() {} });
    const stop = mod.watchStoreLinks(document);
    await new Promise((r) => setTimeout(r, 50));
    expect(observed).not.toHaveBeenCalled();
    stop();
    vi.unstubAllGlobals();
  });
});
