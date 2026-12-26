import { describe, expect, it, vi } from "vitest";
import { Readable } from "node:stream";
import { LIMIT, createHandler, visitorKey } from "./image-embed.js";
import { IMAGE_EMBEDDING_DIM, IMAGE_MODEL_DTYPE, IMAGE_MODEL_ID } from "@epicmkt/shared/imageSearchModel";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PACKED_TYPE, decodeViews, unpackViews, EMBEDDING_DIM, MODEL_DTYPE, MODEL_ID, VIEW_BYTES, l2, splitViews } from "./_lib/embedServer.js";

const call = async (handler, { method = "POST", bytes = Buffer.alloc(VIEW_BYTES, 7), headers = {}, url } = {}) => {
  const req = Object.assign(Readable.from(bytes.length ? [bytes] : []), { method, headers, url });
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(body) { this.body = JSON.parse(body); } };
  await handler(req, res);
  return res;
};

const model = (count = 1) => {
  const lib = {
    RawImage: class { constructor(data, w, h, c) { this.data = data; this.w = w; this.h = h; this.c = c; } }
  };
  return Promise.resolve({ lib, processor: async (image) => image, model: vi.fn(async () => ({ image_embeds: { data: Float32Array.from({ length: 512 }, (_, i) => (i === count ? 3 : 0)) } } )) });
};

const spread = () => {
  const calls = [];
  const lib = { RawImage: class {} };
  let n = 0;
  const run = vi.fn(async () => {
    const data = new Float32Array(512);
    data[n % 8] = 1;
    n += 1;
    return { image_embeds: { data } };
  });
  return { calls, ready: () => Promise.resolve({ lib, processor: async (image) => image, model: run }) };
};

describe("image-embed with search", () => {
  const withEnv = async (run) => {
    process.env.SUPABASE_URL = "https://x.supabase.co";
    process.env.SUPABASE_ANON_KEY = "k";
    try {
      return await run();
    } finally {
      delete process.env.SUPABASE_URL;
      delete process.env.SUPABASE_ANON_KEY;
    }
  };
  it("searches in the same request for find=first", () =>
    withEnv(async () => {
      const search = vi.fn(async () => ({ results: [{ id: "a", similarity: 0.9 }], timing: { search: 5, hints: 3 } }));
      const { ready } = spread();
      const res = await call(createHandler({ permit: async () => true, ready, search }), { url: "/api/image-embed?find=first&colors=black,red&limit=20" });
      expect(res.statusCode).toBe(200);
      expect(res.body.results).toEqual([{ id: "a", similarity: 0.9 }]);
      expect(res.body.embeddings).toHaveLength(1);
      const arg = search.mock.calls[0][0];
      expect(arg.crops).toEqual([]);
      expect(arg.embedding).toEqual(res.body.embeddings[0]);
      expect(arg.limit).toBe(20);
      expect(arg.colors).toEqual(["black", "red"]);
      expect(res.headers["Server-Timing"]).toMatch(/model;dur=\d+, search;dur=5, hints;dur=3/);
    }));
  it("builds the refined query from eight views for find=refine", () =>
    withEnv(async () => {
      const search = vi.fn(async () => ({ results: [], timing: { search: 1, hints: 0 } }));
      const { ready } = spread();
      const res = await call(createHandler({ permit: async () => true, ready, search }), { bytes: Buffer.alloc(VIEW_BYTES * 8, 1), url: "/api/image-embed?find=refine" });
      expect(res.body.embeddings).toHaveLength(8);
      const { embedding, crops } = search.mock.calls[0][0];
      expect(crops).toHaveLength(5);
      expect(embedding[0]).toBeCloseTo(Math.SQRT1_2);
      expect(embedding[1]).toBeCloseTo(Math.SQRT1_2);
      expect(crops[0][2]).toBeCloseTo(Math.SQRT1_2);
      expect(crops[0][3]).toBeCloseTo(Math.SQRT1_2);
      expect(crops[1]).toEqual(res.body.embeddings[4]);
    }));
  it("answers only the vectors when the view count does not fit the mode", () =>
    withEnv(async () => {
      const search = vi.fn();
      const { ready } = spread();
      const res = await call(createHandler({ permit: async () => true, ready, search }), { bytes: Buffer.alloc(VIEW_BYTES * 3, 1), url: "/api/image-embed?find=first" });
      expect(res.body.results).toBeUndefined();
      expect(search).not.toHaveBeenCalled();
    }));
  it("still answers the vectors when the search fails", () =>
    withEnv(async () => {
      const { ready } = spread();
      const res = await call(createHandler({ permit: async () => true, ready, search: async () => { throw new Error("down"); } }), { url: "/api/image-embed?find=first" });
      expect(res.statusCode).toBe(200);
      expect(res.body.embeddings).toHaveLength(1);
      expect(res.body.results).toBeUndefined();
    }));
  it("does not search when the database is not configured or find is missing", async () => {
    const search = vi.fn();
    const { ready } = spread();
    const res = await call(createHandler({ permit: async () => true, ready, search }), { url: "/api/image-embed?find=first" });
    expect(res.body.results).toBeUndefined();
    await withEnv(async () => {
      const plain = await call(createHandler({ permit: async () => true, ready, search }));
      expect(plain.body.results).toBeUndefined();
    });
    expect(search).not.toHaveBeenCalled();
  });
});

describe("warm-up request", () => {
  it("is a packed single view the server can decode", async () => {
    const bytes = readFileSync(resolve(process.cwd(), "../scripts/warm-view.bin"));
    const parts = unpackViews(bytes);
    expect(parts).toHaveLength(1);
    const views = await decodeViews(parts);
    expect(views).toHaveLength(1);
    expect(views[0]).toHaveLength(VIEW_BYTES);
  });
});

describe("image-embed", () => {
  it("answers one unit vector for one view", async () => {
    const res = await call(createHandler({ permit: async () => true, ready: () => model(2) }));
    expect(res.statusCode).toBe(200);
    expect(res.body.embeddings).toHaveLength(1);
    expect(res.body.embeddings[0][2]).toBeCloseTo(1);
    expect(res.headers["Cache-Control"]).toBe("no-store");
  });
  it("answers one vector per view", async () => {
    const res = await call(createHandler({ permit: async () => true, ready: () => model() }), { bytes: Buffer.alloc(VIEW_BYTES * 3, 1) });
    expect(res.body.embeddings).toHaveLength(3);
  });
  it("refuses other methods, empty bodies, odd sizes and too many views", async () => {
    const handler = createHandler({ permit: async () => true, ready: () => model() });
    expect((await call(handler, { method: "GET" })).statusCode).toBe(405);
    expect((await call(handler, { bytes: Buffer.alloc(0) })).statusCode).toBe(400);
    expect((await call(handler, { bytes: Buffer.alloc(VIEW_BYTES + 1) })).statusCode).toBe(400);
    expect((await call(handler, { bytes: Buffer.alloc(VIEW_BYTES * 9) })).statusCode).toBe(400);
  });
  it("answers 503 when the model is not there", async () => {
    const res = await call(createHandler({ permit: async () => true, ready: () => Promise.reject(new Error("missing")) }));
    expect(res.statusCode).toBe(503);
  });
  it("splits views and normalises vectors", () => {
    expect(splitViews(Buffer.alloc(VIEW_BYTES * 2))).toHaveLength(2);
    expect(splitViews(Buffer.alloc(5))).toBeNull();
    expect(() => l2([1, 2])).toThrow();
  });
  it("answers 429 without reading the photo when the visitor is over the limit", async () => {
    const ready = vi.fn();
    const res = await call(createHandler({ permit: async () => false, ready }));
    expect(res.statusCode).toBe(429);
    expect(ready).not.toHaveBeenCalled();
  });
  it("keys the limit on a hashed address and the current minute", () => {
    const a = visitorKey({ headers: { "x-forwarded-for": "1.2.3.4, 9.9.9.9" } }, 120000);
    expect(a).toMatch(/^embed:rl:[0-9a-f]{24}:2$/);
    expect(a).not.toContain("1.2.3.4");
    expect(visitorKey({ headers: { "x-forwarded-for": "1.2.3.4" } }, 130000)).toBe(a);
    expect(visitorKey({ headers: { "x-forwarded-for": "5.6.7.8" } }, 120000)).not.toBe(a);
    expect(LIMIT).toBe(10);
  });
  it("uses the same model as the index", () => {
    expect([MODEL_ID, MODEL_DTYPE, EMBEDDING_DIM]).toEqual([IMAGE_MODEL_ID, IMAGE_MODEL_DTYPE, IMAGE_EMBEDDING_DIM]);
  });
  it("decodes packed views through the decoder", async () => {
    const packed = Buffer.concat([Buffer.from([2, 0, 0, 0, 3, 0, 0, 0, 2]), Buffer.from("abc"), Buffer.from("de")]);
    const seen = [];
    const decode = async (parts) => (seen.push(...parts.map(String)), parts.map(() => new Uint8Array(VIEW_BYTES)));
    const res = await call(createHandler({ permit: async () => true, ready: () => model(), decode }), { bytes: packed, headers: { "content-type": PACKED_TYPE } });
    expect(res.statusCode).toBe(200);
    expect(res.body.embeddings).toHaveLength(2);
    expect(seen).toEqual(["abc", "de"]);
  });
  it("refuses a packed body that does not add up", async () => {
    const handler = createHandler({ permit: async () => true, ready: () => model() });
    const res = await call(handler, { bytes: Buffer.from([2, 0, 0, 0, 9, 0, 0, 0, 9, 1]), headers: { "content-type": PACKED_TYPE } });
    expect(res.statusCode).toBe(400);
    expect(unpackViews(Buffer.from([1, 0, 0, 0, 1, 7]))).toHaveLength(1);
    expect(unpackViews(Buffer.from([0, 0, 0, 0, 1, 7]))).toBeNull();
  });
  it("turns each decoded photo into 224 square RGB bytes", async () => {
    const calls = [];
    const chain = { flatten: () => chain, removeAlpha: () => chain, resize: (w, h) => (calls.push([w, h]), chain), raw: () => chain, toBuffer: async () => ({ data: Buffer.alloc(VIEW_BYTES) }) };
    const out = await decodeViews([Buffer.from("x")], { loadSharp: async () => () => chain });
    expect(out[0]).toHaveLength(VIEW_BYTES);
    expect(calls).toEqual([[224, 224]]);
  });
});
