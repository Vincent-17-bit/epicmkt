import { describe, expect, it, vi } from "vitest";
import { DIM, GRID, CENTRE, MAX_SIDE, fitSize, preloadModel, ImageError, averageVectors, checkFile, cropBox, embedImage, embedImageMulti, embedImageStaged, embedBatch, embedOnServer, foundFor, packViews, toRgb, flipCanvas, normalize, squareLayout } from "./imageEmbed.js";

const file = (name, type, size = 1000) => ({ name, type, size });

describe("checkFile", () => {
  it("accepts common photo types", () => {
    for (const f of [file("a.jpg", "image/jpeg"), file("a.png", "image/png"), file("a.webp", "image/webp"), file("camera", "image/jpeg")]) {
      expect(checkFile(f)).toBe(f);
    }
  });
  it("accepts a pasted image with no name", () => {
    expect(() => checkFile(file("", "image/png"))).not.toThrow();
  });
  it("names HEIC clearly", () => {
    expect(() => checkFile(file("IMG_1.HEIC", ""))).toThrow(expect.objectContaining({ code: "heic" }));
    expect(() => checkFile(file("a", "image/heif"))).toThrow(expect.objectContaining({ code: "heic" }));
  });
  it("rejects non-images, empty and huge files", () => {
    expect(() => checkFile(file("a.pdf", "application/pdf"))).toThrow(expect.objectContaining({ code: "type" }));
    expect(() => checkFile(file("a.jpg", "image/jpeg", 0))).toThrow(expect.objectContaining({ code: "empty" }));
    expect(() => checkFile(file("a.jpg", "image/jpeg", 16 * 1024 * 1024))).toThrow(expect.objectContaining({ code: "size" }));
    expect(() => checkFile(null)).toThrow(ImageError);
  });
});

describe("squareLayout", () => {
  it("pads a wide photo and keeps all of it", () => {
    expect(squareLayout(400, 200, 224)).toEqual({ dx: 0, dy: 56, dw: 224, dh: 112 });
  });
  it("pads a tall photo", () => {
    expect(squareLayout(100, 400, 224)).toEqual({ dx: 84, dy: 0, dw: 56, dh: 224 });
  });
  it("fills a square photo", () => {
    expect(squareLayout(500, 500, 224)).toEqual({ dx: 0, dy: 0, dw: 224, dh: 224 });
  });
  it("never produces a zero side", () => {
    const l = squareLayout(10000, 1, 224);
    expect(l.dh).toBeGreaterThanOrEqual(1);
  });
});

describe("cropBox", () => {
  it("is the whole photo without a crop", () => {
    expect(cropBox(800, 600, null)).toEqual({ sx: 0, sy: 0, sw: 800, sh: 600 });
  });
  it("maps a normalised box to pixels and clamps it inside the photo", () => {
    expect(cropBox(1000, 500, { x: 0.5, y: 0.2, w: 0.25, h: 0.5 })).toEqual({ sx: 500, sy: 100, sw: 250, sh: 250 });
    expect(cropBox(1000, 500, { x: 0.9, y: 0.9, w: 0.5, h: 0.5 })).toEqual({ sx: 900, sy: 450, sw: 100, sh: 50 });
    expect(cropBox(100, 100, { x: -1, y: 2, w: 0, h: 0 }).sw).toBeGreaterThanOrEqual(1);
  });
});

describe("normalize", () => {
  it("returns a unit vector", () => {
    const v = normalize([3, 4]);
    expect(v[0]).toBeCloseTo(0.6);
    expect(Math.hypot(...v)).toBeCloseTo(1);
  });
  it("rejects a zero vector", () => {
    expect(() => normalize([0, 0])).toThrow(ImageError);
  });
});

describe("embedImage", () => {
  const vector = Array.from({ length: DIM }, (_, i) => i / DIM);
  it("runs prepare then the embedder and checks the size", async () => {
    const calls = [];
    const out = await embedImage(file("a.jpg", "image/jpeg"), {
      crop: { x: 0, y: 0, w: 1, h: 1 },
      prepare: async (f, c) => (calls.push(c), "canvas"),
      embedder: async (canvas) => (calls.push(canvas), vector),
      flip: (canvas) => `${canvas}-flipped`
    });
    expect(out).toHaveLength(DIM);
    expect(calls[1]).toBe("canvas");
    expect(calls[2]).toBe("canvas-flipped");
  });
  it("averages the photo and its mirror image into one unit vector", async () => {
    const a = Array.from({ length: DIM }, (_, i) => (i === 0 ? 1 : 0));
    const b = Array.from({ length: DIM }, (_, i) => (i === 1 ? 1 : 0));
    const out = await embedImage(file("a.jpg", "image/jpeg"), {
      prepare: async () => "c",
      flip: () => "f",
      embedder: async (canvas) => (canvas === "c" ? a : b)
    });
    expect(out[0]).toBeCloseTo(Math.SQRT1_2);
    expect(out[1]).toBeCloseTo(Math.SQRT1_2);
    expect(Math.hypot(...out)).toBeCloseTo(1);
  });
  it("fails when the mirrored embedding is the wrong size", async () => {
    let n = 0;
    await expect(
      embedImage(file("a.jpg", "image/jpeg"), { prepare: async () => 1, flip: () => 2, embedder: async () => (n++ ? [1] : vector) })
    ).rejects.toMatchObject({ code: "embed" });
  });
  it("fails on a wrong-sized vector", async () => {
    await expect(embedImage(file("a.jpg", "image/jpeg"), { prepare: async () => 1, flip: () => 2, embedder: async () => [1, 2] })).rejects.toMatchObject({ code: "embed" });
  });
  it("fails before decoding when the file is bad", async () => {
    await expect(embedImage(file("a.pdf", "application/pdf"), { prepare: async () => 1, embedder: async () => vector })).rejects.toMatchObject({ code: "type" });
  });
});

describe("averageVectors", () => {
  it("returns the normalised mean", () => {
    const out = averageVectors([[1, 0], [0, 1]]);
    expect(out[0]).toBeCloseTo(Math.SQRT1_2);
    expect(out[1]).toBeCloseTo(Math.SQRT1_2);
  });
  it("rejects opposite vectors that cancel out", () => {
    expect(() => averageVectors([[1, 0], [-1, 0]])).toThrow(ImageError);
  });
});

describe("flipCanvas", () => {
  it("draws the source mirrored onto a canvas of the same size", () => {
    const calls = [];
    const ctx = { translate: (...a) => calls.push(["translate", ...a]), scale: (...a) => calls.push(["scale", ...a]), drawImage: (...a) => calls.push(["draw", a.length]) };
    const made = { getContext: () => ctx };
    const spy = vi.spyOn(document, "createElement").mockReturnValue(made);
    try {
      const out = flipCanvas({ width: 30, height: 20 });
      expect(out).toBe(made);
      expect([made.width, made.height]).toEqual([30, 20]);
      expect(calls).toEqual([["translate", 30, 0], ["scale", -1, 1], ["draw", 3]]);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("embedImageMulti", () => {
  const unit = (i) => Array.from({ length: DIM }, (_, k) => (k === i ? 1 : 0));
  const run = (options = {}) => {
    const seen = [];
    const promise = embedImageMulti(file("a.jpg", "image/jpeg"), {
      prepare: async (f, c) => (seen.push(c), c ? ["whole"] : ["full", "centre", "g1", "g2", "g3", "g4"]),
      flip: (v) => `${v}-flip`,
      embedder: async (v) => unit(["full", "full-flip", "centre", "centre-flip", "g1", "g2", "g3", "g4", "whole", "whole-flip"].indexOf(v)),
      ...options
    });
    return { promise, seen };
  };
  it("embeds the full photo, the centre and four grid crops", async () => {
    const { promise } = run();
    const out = await promise;
    expect(out.embedding).toHaveLength(DIM);
    expect(out.crops).toHaveLength(5);
    expect(out.crops.every((v) => v.length === DIM)).toBe(true);
  });
  it("mirrors the full photo and the centre crop but not the grid crops", async () => {
    const calls = [];
    await run({ embedder: async (v) => (calls.push(v), unit(0)) }).promise;
    expect(calls).toEqual(["full", "full-flip", "centre", "centre-flip", "g1", "g2", "g3", "g4"]);
  });
  it("keeps the mirror average for the full photo", async () => {
    const { embedding } = await run().promise;
    expect(embedding[0]).toBeCloseTo(Math.SQRT1_2);
    expect(embedding[1]).toBeCloseTo(Math.SQRT1_2);
  });
  it("sends no extra crops when the shopper chose their own area", async () => {
    const { promise, seen } = run({ crop: { x: 0, y: 0, w: 0.5, h: 0.5 } });
    const out = await promise;
    expect(out.crops).toEqual([]);
    expect(seen[0]).toEqual({ x: 0, y: 0, w: 0.5, h: 0.5 });
  });
  it("fails on a wrong-sized vector and on a bad file", async () => {
    await expect(run({ embedder: async () => [1, 2] }).promise).rejects.toMatchObject({ code: "embed" });
    await expect(embedImageMulti(file("a.pdf", "application/pdf"), { prepare: async () => [], embedder: async () => unit(0) })).rejects.toMatchObject({ code: "type" });
  });
  it("uses crop boxes that stay inside the photo", () => {
    for (const box of [CENTRE, ...GRID]) {
      expect(box.x + box.w).toBeLessThanOrEqual(1 + 1e-9);
      expect(box.y + box.h).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
});

describe("fitSize", () => {
  it("shrinks a 4000x3000 photo so the long side is 512", () => {
    expect(fitSize(4000, 3000)).toEqual({ w: 512, h: 384 });
    expect(fitSize(3000, 4000)).toEqual({ w: 384, h: 512 });
  });
  it("leaves a small photo alone and never makes a zero side", () => {
    expect(fitSize(300, 200)).toEqual({ w: 300, h: 200 });
    expect(fitSize(100000, 10).h).toBeGreaterThanOrEqual(1);
    expect(MAX_SIDE).toBe(512);
  });
});

describe("preloadModel", () => {
  it("does nothing on a data saver connection", () => {
    const original = Object.getOwnPropertyDescriptor(navigator, "connection");
    Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true });
    try {
      expect(preloadModel()).toBeUndefined();
    } finally {
      if (original) Object.defineProperty(navigator, "connection", original);
      else delete navigator.connection;
    }
  });
});

describe("embedImageStaged", () => {
  const unit = (i) => Array.from({ length: DIM }, (_, k) => (k === i ? 1 : 0));
  it("runs one model pass up front and the rest only when asked", async () => {
    let passes = 0;
    const out = await embedImageStaged(file("a.jpg", "image/jpeg"), {
      prepare: async () => ["full", "centre", "g1", "g2", "g3", "g4"],
      flip: (v) => `${v}-flip`,
      embedder: async () => (passes += 1, unit(passes % DIM))
    });
    expect(out.embedding).toHaveLength(DIM);
    expect(passes).toBe(1);
    const more = await out.refine();
    expect(more.embedding).toHaveLength(DIM);
    expect(more.crops).toHaveLength(5);
    expect(passes).toBe(8);
  });
});

describe("embedImageMulti timing", () => {
  const unit = (i) => Array.from({ length: DIM }, (_, k) => (k === i ? 1 : 0));
  it("decodes once and runs at most eight model passes", async () => {
    let decodes = 0;
    let passes = 0;
    const started = performance.now();
    await embedImageMulti(file("a.jpg", "image/jpeg"), {
      prepare: async () => (decodes += 1, ["full", "centre", "g1", "g2", "g3", "g4"]),
      flip: (v) => `${v}-flip`,
      embedder: async () => {
        passes += 1;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return unit(passes % DIM);
      }
    });
    const elapsed = performance.now() - started;
    expect(decodes).toBe(1);
    expect(passes).toBe(8);
    expect(elapsed).toBeLessThan(1200);
  });
});

describe("server embedding", () => {
  const unit = (i) => Array.from({ length: DIM }, (_, k) => (k === i ? 1 : 0));
  const canvas = (fill) => ({ getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(224 * 224 * 4).fill(fill) }) }) });
  it("turns a canvas into packed RGB bytes", () => {
    const rgb = toRgb(canvas(9));
    expect(rgb).toHaveLength(224 * 224 * 3);
    expect(rgb[0]).toBe(9);
  });
  it("posts every view in one request and returns one vector each", async () => {
    const fetcher = vi.fn(async () => ({ ok: true, json: async () => ({ embeddings: [unit(0), unit(1)] }) }));
    const out = await embedOnServer([canvas(1), canvas(2)], { fetcher });
    expect(out).toHaveLength(2);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][1].body).toHaveLength(2 * 224 * 224 * 3);
  });
  it("asks the server to search in the same request and keeps the results for the vector", async () => {
    const fetcher = vi.fn(async () => ({ ok: true, json: async () => ({ embeddings: [unit(0)], results: [{ id: "a", similarity: 0.9 }] }) }));
    const out = await embedOnServer([canvas(1)], { fetcher, find: "first", colors: ["black", "red"] });
    expect(fetcher.mock.calls[0][0]).toBe("/api/image-embed?find=first&colors=black,red");
    expect(foundFor(out[0])).toEqual([{ id: "a", similarity: 0.9 }]);
    expect(foundFor(unit(0))).toBeNull();
  });
  it("sends the full view ahead of the refine views and hands back only the views asked for", async () => {
    const fetcher = vi.fn(async () => ({ ok: true, json: async () => ({ embeddings: [unit(0), unit(1), unit(2)], results: [] }) }));
    const out = await embedOnServer([canvas(1), canvas(2)], { fetcher, find: "refine", extra: canvas(3) });
    expect(fetcher.mock.calls[0][1].body).toHaveLength(3 * 224 * 224 * 3);
    expect(out).toEqual([unit(1), unit(2)]);
    expect(foundFor(out)).toEqual([]);
  });
  it("leaves no stored results when the server sent none", async () => {
    const fetcher = vi.fn(async () => ({ ok: true, json: async () => ({ embeddings: [unit(0)] }) }));
    const out = await embedOnServer([canvas(1)], { fetcher, find: "first" });
    expect(foundFor(out[0])).toBeNull();
  });
  it("rejects a failed or malformed answer", async () => {
    await expect(embedOnServer([canvas(1)], { fetcher: async () => ({ ok: false, status: 503 }) })).rejects.toThrow("image_embed_503");
    await expect(embedOnServer([canvas(1)], { fetcher: async () => ({ ok: true, json: async () => ({ embeddings: [] }) }) })).rejects.toThrow("image_embed_shape");
  });
  it("uses the server and never loads the phone model when it answers", async () => {
    const local = vi.fn();
    const out = await embedBatch(["a"], undefined, { server: async () => [unit(3)], local });
    expect(out).toEqual([unit(3)]);
    expect(local).not.toHaveBeenCalled();
  });
  it("falls back to the phone model only when the server fails", async () => {
    const local = vi.fn(async () => unit(5));
    const out = await embedBatch(["a", "b"], undefined, { server: async () => { throw new Error("down"); }, local });
    expect(out).toEqual([unit(5), unit(5)]);
    expect(local).toHaveBeenCalledTimes(2);
  });
  it("sends the first view alone, then the other seven together", async () => {
    const sizes = [];
    const batch = async (views) => (sizes.push(views.length), views.map((_, i) => unit(i)));
    const out = await embedImageStaged(file("a.jpg", "image/jpeg"), { batch, prepare: async () => ["full", "centre", "g1", "g2", "g3", "g4"], flip: (v) => v });
    expect(sizes).toEqual([1]);
    const more = await out.refine();
    expect(sizes).toEqual([1, 7]);
    expect(more.crops).toHaveLength(5);
  });
  it("passes the search mode to the batch and keeps the refined results", async () => {
    const metas = [];
    const fetcher = async (url, init) => {
      const views = init.body.length / (224 * 224 * 3);
      return { ok: true, json: async () => ({ embeddings: Array.from({ length: views }, (_, i) => unit(i)), results: [{ id: "r", similarity: 0.8 }] }) };
    };
    const canvasOf = (fill) => ({ getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(224 * 224 * 4).fill(fill) }) }) });
    const batch = (views, progress, meta) => (metas.push(meta), embedBatch(views, progress, { ...meta, server: (list, options) => embedOnServer(list, { ...options, fetcher }) }));
    const out = await embedImageStaged(file("a.jpg", "image/jpeg"), { batch, prepare: async () => [canvasOf(1), canvasOf(2), canvasOf(3), canvasOf(4), canvasOf(5), canvasOf(6)], flip: (v) => v });
    expect(metas[0].find).toBe("first");
    expect(foundFor(out.embedding)).toEqual([{ id: "r", similarity: 0.8 }]);
    const more = await out.refine();
    expect(metas[1].find).toBe("refine");
    expect(metas[1].extra).toBeTruthy();
    expect(foundFor(more.embedding)).toEqual([{ id: "r", similarity: 0.8 }]);
  });
  const encoded = (bytes) => ({ toBlob: (done) => done({ size: bytes.length, arrayBuffer: async () => Uint8Array.from(bytes).buffer }) });
  it("packs encoded views with a count and lengths", async () => {
    const out = await packViews([encoded([1, 2, 3]), encoded([4, 5])]);
    expect(Array.from(out)).toEqual([2, 0, 0, 0, 3, 0, 0, 0, 2, 1, 2, 3, 4, 5]);
  });
  it("gives up on packing when a canvas cannot encode", async () => {
    expect(await packViews([canvas(1)])).toBeNull();
    expect(await packViews([{ toBlob: (done) => done(null) }])).toBeNull();
  });
  it("posts the packed views when the browser can encode them", async () => {
    const fetcher = vi.fn(async () => ({ ok: true, json: async () => ({ embeddings: [unit(0)] }) }));
    await embedOnServer([encoded([1, 2, 3])], { fetcher });
    expect(fetcher.mock.calls[0][1].headers["Content-Type"]).toBe("application/x-epic-views");
  });
  it("reads the photo's colours from the full view", async () => {
    const red = { getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(224 * 224 * 4).map((_, i) => [220, 20, 30, 255][i % 4]) }) }) };
    const out = await embedImageStaged(file("a.jpg", "image/jpeg"), { batch: async (views) => views.map(() => unit(0)), prepare: async () => [red], flip: (v) => v });
    expect(out.colors).toEqual(["red"]);
  });
  it("gives no colours when the view cannot be read", async () => {
    const out = await embedImageStaged(file("a.jpg", "image/jpeg"), { batch: async (views) => views.map(() => unit(0)), prepare: async () => ["full"], flip: (v) => v });
    expect(out.colors).toEqual([]);
  });
});
