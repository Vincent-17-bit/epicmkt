import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { earlyFlashScript } from "../../../build/earlyFlashScript.js";
import { takeEarlyFlashRows, takeEarlyShopFlashRows } from "./early.js";

// Runs the inline script the way a browser would, with stand-ins for location, window and fetch, and says what it asked for.
function run(pathname) {
  const html = earlyFlashScript({ url: "https://x.supabase.co", key: "anon-key" });
  const code = html.replace(/^<script>/, "").replace(/<\/script>$/, "");
  const win = {};
  const asked = [];
  const fetch = (url, init) => {
    asked.push({ url, headers: init.headers });
    return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
  };
  new Function("location", "window", "fetch", code)({ pathname }, win, fetch);
  return { win, asked };
}

describe("the inline early flash script", () => {
  it("asks for every shop's sales on an ordinary page", () => {
    const { win, asked } = run("/");
    expect(asked).toHaveLength(1);
    expect(asked[0].url).toBe("https://x.supabase.co/rest/v1/public_flash_sales?select=*&order=ends_at.asc&limit=500");
    expect(win.__epicFlash).toBeTruthy();
    expect(win.__epicFlashShop).toBeUndefined();
  });

  it("asks only for that store's sales on a store page, and not for every shop's", () => {
    const { win, asked } = run("/b/mama-njeri");
    expect(asked).toHaveLength(1);
    expect(asked[0].url).toContain("&business_slug=eq.mama-njeri");
    expect(win.__epicFlashShop.slug).toBe("mama-njeri");
    expect(win.__epicFlash).toBeUndefined();
  });

  it("encodes a slug safely", () => {
    const { win, asked } = run("/b/caf%C3%A9%20bar");
    expect(win.__epicFlashShop.slug).toBe("café bar");
    expect(asked[0].url).toContain("business_slug=eq.caf%C3%A9%20bar");
  });

  it("a store page with a trailing slash is still a store page", () => {
    expect(run("/b/mama-njeri/").win.__epicFlashShop.slug).toBe("mama-njeri");
  });

  it("an item page keeps the all-shops read: it prices from it", () => {
    const { win, asked } = run("/b/mama-njeri/i/abc");
    expect(asked[0].url).not.toContain("business_slug");
    expect(win.__epicFlash).toBeTruthy();
    expect(win.__epicFlashShop).toBeUndefined();
  });

  it("a short link asks for nothing: it only forwards to a store page", () => {
    const { win, asked } = run("/s/abc123");
    expect(asked).toHaveLength(0);
    expect(win.__epicFlash).toBeUndefined();
    expect(win.__epicFlashShop).toBeUndefined();
  });

  it("never throws on a broken address", () => {
    expect(() => run("/b/%E0%A4%A")).not.toThrow();
  });

  it("sends the public key and nothing else", () => {
    const { asked } = run("/");
    expect(asked[0].headers).toEqual({ apikey: "anon-key", Authorization: "Bearer anon-key" });
  });
});

describe("taking the early answers", () => {
  const answer = (rows, over = {}) => ({ sent: Date.now(), slug: null, promise: Promise.resolve({ rows, receivedAt: Date.now() }), ...over });
  beforeEach(() => {
    window.__epicFlash = null;
    window.__epicFlashShop = null;
  });
  afterEach(() => vi.useRealTimers());

  it("gives a store's answer to that store, once", async () => {
    window.__epicFlashShop = answer([{ id: "s1" }], { slug: "mama" });
    expect((await takeEarlyShopFlashRows("mama")).rows).toEqual([{ id: "s1" }]);
    expect(await takeEarlyShopFlashRows("mama")).toBeNull();
  });

  it("never gives one store's answer to another store", async () => {
    window.__epicFlashShop = answer([{ id: "s1" }], { slug: "mama" });
    expect(await takeEarlyShopFlashRows("other")).toBeNull();
    expect(await takeEarlyShopFlashRows(null)).toBeNull();
  });

  it("drops an answer that is too old, or that failed", async () => {
    window.__epicFlashShop = answer([{ id: "s1" }], { slug: "mama", sent: Date.now() - 20_000 });
    expect(await takeEarlyShopFlashRows("mama")).toBeNull();
    window.__epicFlashShop = { sent: Date.now(), slug: "mama", promise: Promise.resolve(null) };
    expect(await takeEarlyShopFlashRows("mama")).toBeNull();
    window.__epicFlashShop = { sent: Date.now(), slug: "mama", promise: Promise.reject(new Error("net")) };
    expect(await takeEarlyShopFlashRows("mama")).toBeNull();
  });

  it("the all-shops answer is still used once", async () => {
    window.__epicFlash = answer([{ id: "g1" }]);
    expect((await takeEarlyFlashRows()).rows).toEqual([{ id: "g1" }]);
    expect(await takeEarlyFlashRows()).toBeNull();
  });
});
