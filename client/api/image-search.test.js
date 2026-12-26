import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("./_lib/supabase.js", () => ({ configured: () => true, rpc: vi.fn(async () => [{ item_id: "x", similarity: 0.7, type_id: "bottle", type_name: "Bottles" }]) }));

import handler, { parseEmbedding, variantParam } from "./image-search.js";
import { rpc } from "./_lib/supabase.js";
import { MODEL_KEY } from "./_lib/model.js";

const searches = () => rpc.mock.calls.filter(([name]) => name === "search_items_by_image");
const vec = (n = 512, v = 1) => new Array(n).fill(v);
const post = (body) => new Request("https://x.test/api/image-search", { method: "POST", body: JSON.stringify(body) });

beforeAll(async () => {
  rpc.mockImplementationOnce(async () => {
    throw new Error("supabase_404");
  });
  await handler(post({ embedding: vec() }));
  rpc.mockClear();
});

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
    expect(await res.json()).toEqual({ results: [{ id: "x", similarity: 0.7, typeId: "bottle", typeName: "Bottles", restricted: false, variantParam: null }] });
    expect(searches().at(-1)[1].p_limit).toBe(100);
    expect(searches().at(-1)[1].p_margin).toBe(0.06);
  });
  it("passes the restricted flag through and defaults it to false", async () => {
    rpc.mockResolvedValueOnce([{ item_id: "r", similarity: 0.9, type_id: null, type_name: null, restricted: true }, { item_id: "s", similarity: 0.8 }]);
    const body = await (await handler(post({ embedding: vec() }))).json();
    expect(body.results.map((r) => r.restricted)).toEqual([true, false]);
  });
  it("searches each crop too and merges by best similarity with a penalty for crop-only matches", async () => {
    rpc.mockReset();
    rpc.mockResolvedValueOnce([{ item_id: "a", similarity: 0.9 }]).mockResolvedValueOnce([{ item_id: "a", similarity: 0.95 }, { item_id: "b", similarity: 0.9 }]);
    const body = await (await handler(post({ embedding: vec(), crops: [vec(512, 2)] }))).json();
    expect(searches()).toHaveLength(2);
    expect(body.results.map((r) => [r.id, Math.round(r.similarity * 100) / 100])).toEqual([["a", 0.92], ["b", 0.87]]);
  });
  it("rejects bad or too many crops", async () => {
    expect((await handler(post({ embedding: vec(), crops: [[1]] }))).status).toBe(400);
    expect((await handler(post({ embedding: vec(), crops: "x" }))).status).toBe(400);
    expect((await handler(post({ embedding: vec(), crops: Array.from({ length: 6 }, () => vec()) }))).status).toBe(400);
  });
  it("passes a variant link only for a safe, unrestricted item", async () => {
    rpc.mockResolvedValueOnce([{ item_id: "a", similarity: 0.9, variant_param: "red.l" }, { item_id: "b", similarity: 0.8, restricted: true, variant_param: "500.mg" }, { item_id: "c", similarity: 0.7, variant_param: "bad value;" }]);
    const body = await (await handler(post({ embedding: vec() }))).json();
    expect(body.results.map((r) => r.variantParam)).toEqual(["red.l", null, null]);
  });
  it("sends the variant margin from IMAGE_SEARCH_VARIANT_MARGIN with 0.04 as default", async () => {
    await handler(post({ embedding: vec() }));
    expect(searches().at(-1)[1].p_variant_margin).toBe(0.04);
    process.env.IMAGE_SEARCH_VARIANT_MARGIN = "0.07";
    try {
      await handler(post({ embedding: vec() }));
      expect(searches().at(-1)[1].p_variant_margin).toBe(0.07);
      process.env.IMAGE_SEARCH_VARIANT_MARGIN = "9";
      await handler(post({ embedding: vec() }));
      expect(searches().at(-1)[1].p_variant_margin).toBe(0.04);
    } finally {
      delete process.env.IMAGE_SEARCH_VARIANT_MARGIN;
    }
  });
  it("variantParam accepts value ids joined by dots and nothing else", () => {
    expect(variantParam("grey.256")).toBe("grey.256");
    expect(variantParam("a b")).toBeNull();
    expect(variantParam(5)).toBeNull();
    expect(variantParam("")).toBeNull();
  });
  it("drops weak matches with a floor of 0.725 unless IMAGE_SEARCH_MIN overrides it", async () => {
    await handler(post({ embedding: vec() }));
    expect(searches().at(-1)[1].p_min).toBe(0.725);
    process.env.IMAGE_SEARCH_MIN = "0.8";
    try {
      await handler(post({ embedding: vec() }));
      expect(searches().at(-1)[1].p_min).toBe(0.8);
      process.env.IMAGE_SEARCH_MIN = "nonsense";
      await handler(post({ embedding: vec() }));
      expect(searches().at(-1)[1].p_min).toBe(0.725);
    } finally {
      delete process.env.IMAGE_SEARCH_MIN;
    }
  });
  it("asks only for vectors of the configured model", async () => {
    await handler(post({ embedding: vec() }));
    expect(searches().at(-1)[1].p_model).toBe(MODEL_KEY);
  });

  it("passes the text weight from IMAGE_SEARCH_TEXT_WEIGHT and defaults to 0.5", async () => {
    await handler(post({ embedding: vec() }));
    expect(searches().at(-1)[1].p_text_weight).toBe(0.5);
    process.env.IMAGE_SEARCH_TEXT_WEIGHT = "0.3";
    try {
      await handler(post({ embedding: vec() }));
      expect(searches().at(-1)[1].p_text_weight).toBe(0.3);
      process.env.IMAGE_SEARCH_TEXT_WEIGHT = "5";
      await handler(post({ embedding: vec() }));
      expect(searches().at(-1)[1].p_text_weight).toBe(0.5);
      process.env.IMAGE_SEARCH_TEXT_WEIGHT = "0";
      await handler(post({ embedding: vec() }));
      expect(searches().at(-1)[1].p_text_weight).toBe(0);
    } finally {
      delete process.env.IMAGE_SEARCH_TEXT_WEIGHT;
    }
  });
  it("passes the product type boost from IMAGE_SEARCH_TYPE_BOOST and ignores bad values", async () => {
    await handler(post({ embedding: vec() }));
    expect("p_type_boost" in searches().at(-1)[1]).toBe(false);
    process.env.IMAGE_SEARCH_TYPE_BOOST = "0.08";
    try {
      await handler(post({ embedding: vec() }));
      expect(searches().at(-1)[1].p_type_boost).toBe(0.08);
      process.env.IMAGE_SEARCH_TYPE_BOOST = "3";
      await handler(post({ embedding: vec() }));
      expect("p_type_boost" in searches().at(-1)[1]).toBe(false);
    } finally {
      delete process.env.IMAGE_SEARCH_TYPE_BOOST;
    }
  });
  it("leaves type fields null when the database sends none", async () => {
    rpc.mockResolvedValueOnce([{ item_id: "y", similarity: 0.8 }]);
    expect((await (await handler(post({ embedding: vec() }))).json()).results[0]).toEqual({ id: "y", similarity: 0.8, typeId: null, typeName: null, restricted: false, variantParam: null });
  });
  it("502s when the database fails", async () => {
    rpc.mockRejectedValueOnce(new Error("x"));
    expect((await handler(post({ embedding: vec() }))).status).toBe(502);
  });
});

describe("hints re-rank", () => {
  const rows = [{ item_id: "a", similarity: 0.8 }, { item_id: "b", similarity: 0.79 }];
  const hintsFor = { queryTags: ["shoe"], items: [{ id: "a", colors: ["blue"], tags: ["bag"] }, { id: "b", colors: ["red"], tags: ["shoe"] }] };
  const named = (name) => rpc.mock.calls.filter(([n]) => n === name);
  it("asks for hints once and lifts a colour and tag match above a near tie", async () => {
    rpc.mockReset();
    rpc.mockResolvedValueOnce(rows).mockResolvedValueOnce(hintsFor);
    const res = await handler(post({ embedding: vec(), colors: ["red"] }));
    const { results } = await res.json();
    expect(results.map((r) => r.id)).toEqual(["b", "a"]);
    expect(named("image_search_hints")).toHaveLength(1);
    expect(named("image_search_hints")[0][1].p_ids).toEqual(["a", "b"]);
    expect(named("image_search_hints")[0][1].p_model).toBe(MODEL_KEY);
  });
  it("keeps the plain order when the hints call fails", async () => {
    rpc.mockReset();
    rpc.mockResolvedValueOnce(rows).mockRejectedValueOnce(new Error("down"));
    const { results } = await (await handler(post({ embedding: vec() }))).json();
    expect(results.map((r) => r.id)).toEqual(["a", "b"]);
  });
  it("skips the hints call when both boosts are 0", async () => {
    const before = process.env.IMAGE_SEARCH_TAG_BOOST;
    process.env.IMAGE_SEARCH_TAG_BOOST = "0";
    try {
      rpc.mockReset();
      rpc.mockResolvedValueOnce(rows);
      await handler(post({ embedding: vec(), colors: ["red"] }));
      expect(named("image_search_hints")).toHaveLength(1);
      rpc.mockReset();
      rpc.mockResolvedValueOnce(rows);
      await handler(post({ embedding: vec() }));
      expect(named("image_search_hints")).toHaveLength(0);
    } finally {
      if (before === undefined) delete process.env.IMAGE_SEARCH_TAG_BOOST;
      else process.env.IMAGE_SEARCH_TAG_BOOST = before;
    }
  });
});
