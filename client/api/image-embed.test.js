import { describe, expect, it, vi } from "vitest";
import { Readable } from "node:stream";
import { createHandler } from "./image-embed.js";
import { VIEW_BYTES, l2, splitViews } from "./_lib/embedServer.js";

const call = async (handler, { method = "POST", bytes = Buffer.alloc(VIEW_BYTES, 7) } = {}) => {
  const req = Object.assign(Readable.from(bytes.length ? [bytes] : []), { method });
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
    const res = await call(createHandler({ ready: () => model(2) }));
    expect(res.statusCode).toBe(200);
    expect(res.body.embeddings).toHaveLength(1);
    expect(res.body.embeddings[0][2]).toBeCloseTo(1);
    expect(res.headers["Cache-Control"]).toBe("no-store");
  });
  it("answers one vector per view", async () => {
    const res = await call(createHandler({ ready: () => model() }), { bytes: Buffer.alloc(VIEW_BYTES * 3, 1) });
    expect(res.body.embeddings).toHaveLength(3);
  });
  it("refuses other methods, empty bodies, odd sizes and too many views", async () => {
    const handler = createHandler({ ready: () => model() });
    expect((await call(handler, { method: "GET" })).statusCode).toBe(405);
    expect((await call(handler, { bytes: Buffer.alloc(0) })).statusCode).toBe(400);
    expect((await call(handler, { bytes: Buffer.alloc(VIEW_BYTES + 1) })).statusCode).toBe(400);
    expect((await call(handler, { bytes: Buffer.alloc(VIEW_BYTES * 9) })).statusCode).toBe(400);
  });
  it("answers 503 when the model is not there", async () => {
    const res = await call(createHandler({ ready: () => Promise.reject(new Error("missing")) }));
    expect(res.statusCode).toBe(503);
  });
  it("splits views and normalises vectors", () => {
    expect(splitViews(Buffer.alloc(VIEW_BYTES * 2))).toHaveLength(2);
    expect(splitViews(Buffer.alloc(5))).toBeNull();
    expect(() => l2([1, 2])).toThrow();
  });
});
