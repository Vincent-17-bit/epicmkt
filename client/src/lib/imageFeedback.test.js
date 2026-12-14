import { describe, expect, it, vi } from "vitest";
import { layoutOf, newSearchId, sendFeedback } from "./imageFeedback.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("newSearchId", () => {
  it("makes a random uuid each time", () => {
    const a = newSearchId();
    expect(a).toMatch(UUID);
    expect(newSearchId()).not.toBe(a);
  });
  it("still makes a uuid without crypto.randomUUID", () => {
    const original = globalThis.crypto.randomUUID;
    Object.defineProperty(globalThis.crypto, "randomUUID", { value: undefined, configurable: true });
    try {
      expect(newSearchId()).toMatch(UUID);
    } finally {
      Object.defineProperty(globalThis.crypto, "randomUUID", { value: original, configurable: true });
    }
  });
});

describe("layoutOf", () => {
  it("names the layout the shopper sees", () => {
    expect(layoutOf({ lead: {}, groups: [] })).toBe("best");
    expect(layoutOf({ lead: null, groups: [{}] })).toBe("chips");
    expect(layoutOf({ lead: null, groups: [] })).toBe("closest");
  });
});

describe("sendFeedback", () => {
  const args = { searchId: "s", event: "open", rank: 2, layout: "best", item: { id: "i", name: "Tee", price: 5 } };
  it("posts only the search id, event, rank, layout and item id", async () => {
    const send = vi.fn(async () => ({ ok: true }));
    sendFeedback(args, send);
    const [url, init] = send.mock.calls[0];
    expect(url).toBe("/api/image-feedback");
    expect(init.method).toBe("POST");
    expect(init.keepalive).toBe(true);
    expect(JSON.parse(init.body)).toEqual({ searchId: "s", event: "open", rank: 2, layout: "best", itemId: "i" });
  });
  it("stays silent when the request fails, throws or is not possible", async () => {
    expect(() => sendFeedback(args, vi.fn(async () => Promise.reject(new Error("offline"))))).not.toThrow();
    expect(() => sendFeedback(args, vi.fn(() => { throw new Error("boom"); }))).not.toThrow();
    expect(() => sendFeedback(args, null)).not.toThrow();
    await Promise.resolve();
  });
  it("sends nothing without a search id or an item", () => {
    const send = vi.fn();
    sendFeedback({ ...args, searchId: null }, send);
    sendFeedback({ ...args, item: null }, send);
    expect(send).not.toHaveBeenCalled();
  });
});
