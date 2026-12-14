import { beforeEach, describe, expect, it, vi } from "vitest";

const state = { configured: true };
vi.mock("./_lib/supabase.js", () => ({ configured: () => state.configured, rpc: vi.fn(async () => true) }));

import handler, { parseEvent } from "./image-feedback.js";
import { rpc } from "./_lib/supabase.js";

const ID = "11111111-1111-4111-8111-111111111111";
const ITEM = "22222222-2222-4222-8222-222222222222";
const good = { searchId: ID, event: "open", rank: 3, layout: "best", itemId: ITEM };
const post = (body, raw = null) => new Request("https://x.test/api/image-feedback", { method: "POST", body: raw ?? JSON.stringify(body) });

beforeEach(() => {
  state.configured = true;
  rpc.mockClear();
  rpc.mockResolvedValue(true);
});

describe("parseEvent", () => {
  it("maps a valid event to the function arguments", () => {
    expect(parseEvent(good)).toEqual({ p_search_id: ID, p_event: "open", p_rank: 3, p_layout: "best", p_item_id: ITEM });
  });
  it("rejects bad ids, events, layouts and ranks", () => {
    for (const bad of [
      { ...good, searchId: "nope" },
      { ...good, itemId: "123" },
      { ...good, searchId: 5 },
      { ...good, event: "click" },
      { ...good, layout: "grid" },
      { ...good, rank: 0 },
      { ...good, rank: 201 },
      { ...good, rank: 1.5 },
      { ...good, rank: "2" },
      { ...good, event: "shown", rank: 2 }
    ]) expect(parseEvent(bad)).toBeNull();
    expect(parseEvent(null)).toBeNull();
    expect(parseEvent([good])).toBeNull();
  });
  it("accepts shown only at rank 1", () => {
    expect(parseEvent({ ...good, event: "shown", rank: 1 })).not.toBeNull();
  });
  it("ignores extra fields so nothing personal can slip through", () => {
    expect(Object.keys(parseEvent({ ...good, userId: "u", ip: "1.2.3.4", embedding: [1] })).sort()).toEqual(["p_item_id", "p_layout", "p_rank", "p_search_id", "p_event"].sort());
  });
});

describe("handler", () => {
  it("only accepts POST", async () => {
    expect((await handler(new Request("https://x.test/api/image-feedback"))).status).toBe(405);
  });
  it("503s when the database is not configured", async () => {
    state.configured = false;
    expect((await handler(post(good))).status).toBe(503);
  });
  it("400s on bad json or an invalid event, without calling the database", async () => {
    expect((await handler(post(null, "{nope"))).status).toBe(400);
    expect((await handler(post({ ...good, rank: 0 }))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("413s on an oversized body", async () => {
    expect((await handler(post(null, JSON.stringify({ ...good, pad: "x".repeat(2000) })))).status).toBe(413);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("records a valid event through the anon-callable function", async () => {
    const res = await handler(post(good));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ recorded: true });
    expect(rpc).toHaveBeenCalledWith("record_image_search_event", parseEvent(good), expect.any(Object));
  });
  it("says not recorded when the database refuses (cap reached)", async () => {
    rpc.mockResolvedValueOnce(false);
    expect(await (await handler(post(good))).json()).toEqual({ recorded: false });
  });
  it("502s when the database fails", async () => {
    rpc.mockRejectedValueOnce(new Error("supabase_500"));
    expect((await handler(post(good))).status).toBe(502);
  });
});
