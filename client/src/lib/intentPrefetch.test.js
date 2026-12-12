import { beforeEach, describe, expect, it, vi } from "vitest";
const start = vi.fn();
vi.mock("./earlyItem.js", () => ({ startEarlyItem: (...a) => start(...a) }));
vi.mock("../api/index.js", () => ({ getBusinessLite: vi.fn() }));
const { installIntentPrefetch, itemTarget } = await import("./intentPrefetch.js");

const ID = "11111111-1111-4111-8111-111111111111";

describe("itemTarget", () => {
  it("reads store and item from a product link, and ignores everything else", () => {
    expect(itemTarget(`/b/mama/i/${ID}`)).toEqual({ slug: "mama", itemId: ID });
    expect(itemTarget(`/b/mama/i/${ID}/?v=2`)).toEqual({ slug: "mama", itemId: ID });
    expect(itemTarget("/b/mama")).toBeNull();
    expect(itemTarget("/b/mama/i/demo-item")).toBeNull();
    expect(itemTarget("https://other.test/search")).toBeNull();
  });
});

describe("installIntentPrefetch", () => {
  let qc;
  beforeEach(() => {
    start.mockReset();
    qc = { prefetchQuery: vi.fn() };
    document.body.innerHTML = `<a id="p" href="/b/s${Math.random().toString(36).slice(2, 6)}/i/${ID}"><span id="in">x</span></a><a id="o" href="/offers">o</a>`;
  });
  it("starts the item and store reads when a product link is pressed, once", () => {
    const off = installIntentPrefetch(qc);
    const el = document.getElementById("in");
    el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(start).toHaveBeenCalledTimes(1);
    expect(start.mock.calls[0][1]).toBe(ID);
    expect(qc.prefetchQuery).toHaveBeenCalledTimes(1);
    off();
  });
  it("does nothing for other links", () => {
    const off = installIntentPrefetch(qc);
    document.getElementById("o").dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(start).not.toHaveBeenCalled();
    off();
  });
});
