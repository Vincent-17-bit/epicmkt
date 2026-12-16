import { describe, expect, it, vi } from "vitest";
import { Readable } from "node:stream";
import { LIMIT, createHandler, visitorKey } from "./image-embed.js";
import { IMAGE_EMBEDDING_DIM, IMAGE_MODEL_DTYPE, IMAGE_MODEL_ID } from "@epicmkt/shared/imageSearchModel";
import { PACKED_TYPE, decodeViews, unpackViews, EMBEDDING_DIM, MODEL_DTYPE, MODEL_ID, VIEW_BYTES, l2, splitViews } from "./_lib/embedServer.js";

const call = async (handler, { method = "POST", bytes = Buffer.alloc(VIEW_BYTES, 7), headers = {} } = {}) => {
  const req = Object.assign(Readable.from(bytes.length ? [bytes] : []), { method, headers });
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
