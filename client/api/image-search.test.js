import { describe, expect, it, vi } from "vitest";

vi.mock("./_lib/supabase.js", () => ({ configured: () => true, rpc: vi.fn(async () => [{ item_id: "x", similarity: 0.7, type_id: "bottle", type_name: "Bottles" }]) }));

import handler, { parseEmbedding } from "./image-search.js";
import { rpc } from "./_lib/supabase.js";

const vec = (n = 512, v = 1) => new Array(n).fill(v);
const post = (body) => new Request("https://x.test/api/image-search", { method: "POST", body: JSON.stringify(body) });

describe("parseEmbedding", () => {
  it("normalises a valid vector", () => {
    const out = parseEmbedding(vec());
    expect(Math.hypot(...out)).toBeCloseTo(1);
  });
  it("rejects wrong length, non-numbers, NaN and zero vectors", () => {
    expect(parseEmbedding(vec(511))).toBeNull();
    expect(parseEmbedding([...vec(511), "1"])).toBeNull();
    expect(parseEmbedding([...vec(511), Number.NaN])).toBeNull();
    expect(parseEmbedding(vec(512, 0))).toBeNull();
    expect(parseEmbedding(null)).toBeNull();
  });
});

describe("handler", () => {
  it("only accepts POST", async () => {
    expect((await handler(new Request("https://x.test/api/image-search"))).status).toBe(405);
  });
  it("400s on a bad body", async () => {
    expect((await handler(post({ embedding: [1] }))).status).toBe(400);
    expect((await handler(new Request("https://x.test/api/image-search", { method: "POST", body: "nope" }))).status).toBe(400);
  });
  it("returns ids with similarity and clamps the limit", async () => {
    const res = await handler(post({ embedding: vec(), limit: 9999 }));
    expect(await res.json()).toEqual({ results: [{ id: "x", similarity: 0.7, typeId: "bottle", typeName: "Bottles", restricted: false }] });
    expect(rpc.mock.calls.at(-1)[1].p_limit).toBe(100);
    expect(rpc.mock.calls.at(-1)[1].p_margin).toBe(0.06);
  });
  it("passes the restricted flag through and defaults it to false", async () => {
    rpc.mockResolvedValueOnce([{ item_id: "r", similarity: 0.9, type_id: null, type_name: null, restricted: true }, { item_id: "s", similarity: 0.8 }]);
    const body = await (await handler(post({ embedding: vec() }))).json();
    expect(body.results.map((r) => r.restricted)).toEqual([true, false]);
  });
  it("drops weak matches with a floor of 0.7 unless IMAGE_SEARCH_MIN overrides it", async () => {
    await handler(post({ embedding: vec() }));
    expect(rpc.mock.calls.at(-1)[1].p_min).toBe(0.7);
    process.env.IMAGE_SEARCH_MIN = "0.8";
    try {
      await handler(post({ embedding: vec() }));
      expect(rpc.mock.calls.at(-1)[1].p_min).toBe(0.8);
      process.env.IMAGE_SEARCH_MIN = "nonsense";
      await handler(post({ embedding: vec() }));
      expect(rpc.mock.calls.at(-1)[1].p_min).toBe(0.7);
    } finally {
      delete process.env.IMAGE_SEARCH_MIN;
    }
  });
  it("passes the text weight from IMAGE_SEARCH_TEXT_WEIGHT and defaults to 0", async () => {
    await handler(post({ embedding: vec() }));
    expect(rpc.mock.calls.at(-1)[1].p_text_weight).toBe(0);
    process.env.IMAGE_SEARCH_TEXT_WEIGHT = "0.3";
    try {
      await handler(post({ embedding: vec() }));
      expect(rpc.mock.calls.at(-1)[1].p_text_weight).toBe(0.3);
      process.env.IMAGE_SEARCH_TEXT_WEIGHT = "5";
      await handler(post({ embedding: vec() }));
      expect(rpc.mock.calls.at(-1)[1].p_text_weight).toBe(0);
    } finally {
      delete process.env.IMAGE_SEARCH_TEXT_WEIGHT;
    }
  });
  it("passes the product type boost from IMAGE_SEARCH_TYPE_BOOST and ignores bad values", async () => {
    await handler(post({ embedding: vec() }));
    expect("p_type_boost" in rpc.mock.calls.at(-1)[1]).toBe(false);
    process.env.IMAGE_SEARCH_TYPE_BOOST = "0.08";
    try {
      await handler(post({ embedding: vec() }));
      expect(rpc.mock.calls.at(-1)[1].p_type_boost).toBe(0.08);
      process.env.IMAGE_SEARCH_TYPE_BOOST = "3";
      await handler(post({ embedding: vec() }));
      expect("p_type_boost" in rpc.mock.calls.at(-1)[1]).toBe(false);
    } finally {
      delete process.env.IMAGE_SEARCH_TYPE_BOOST;
    }
  });
  it("leaves type fields null when the database sends none", async () => {
    rpc.mockResolvedValueOnce([{ item_id: "y", similarity: 0.8 }]);
    expect((await (await handler(post({ embedding: vec() }))).json()).results[0]).toEqual({ id: "y", similarity: 0.8, typeId: null, typeName: null, restricted: false });
  });
  it("502s when the database fails", async () => {
    rpc.mockRejectedValueOnce(new Error("x"));
    expect((await handler(post({ embedding: vec() }))).status).toBe(502);
  });
});
