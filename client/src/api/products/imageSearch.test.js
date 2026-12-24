import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../flash/mode.js", () => ({ isLive: vi.fn(() => true) }));
vi.mock("../flash/index.js", () => ({
  getAllProducts: vi.fn(async () => [
    { id: "a", name: "A", imageUrl: null },
    { id: "b", name: "B", imageUrl: null }
  ])
}));

import { isLive } from "../flash/mode.js";
import { embedOnServer } from "../../lib/imageEmbed.js";
import { searchByImage, warmCatalog } from "./imageSearch.js";

afterEach(() => vi.restoreAllMocks());

describe("searchByImage", () => {
  it("returns nothing in demo mode without calling the network", async () => {
    isLive.mockReturnValueOnce(false);
    const spy = vi.spyOn(globalThis, "fetch");
    expect(await searchByImage([1])).toEqual({ products: [], demo: true });
    expect(spy).not.toHaveBeenCalled();
  });

  it("uses results the server already found and does not call the search again", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    const vector = (await embedOnServer([{ getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(224 * 224 * 4) }) }) }], { find: "first", fetcher: async () => ({ ok: true, json: async () => ({ embeddings: [new Array(512).fill(0.1)], results: [{ id: "a", similarity: 0.9 }] }) }) }))[0];
    const out = await searchByImage(vector);
    expect(out.products.map((p) => p.id)).toEqual(["a"]);
    expect(spy).not.toHaveBeenCalled();
  });
  it("does not load the catalogue ahead of time in demo mode", async () => {
    const { getAllProducts } = await import("../flash/index.js");
    getAllProducts.mockClear();
    isLive.mockReturnValueOnce(false);
    warmCatalog();
    expect(getAllProducts).not.toHaveBeenCalled();
  });
  it("offers the whole shaped catalogue for name matching", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ results: [{ id: "a", similarity: 0.9 }] })));
    const out = await searchByImage(new Array(512).fill(0.1));
    expect(typeof out.catalog).toBe("function");
    expect(out.catalog().map((p) => p.id).sort()).toEqual(["a", "b"]);
  });
  it("carries the product type from the server, null when it sends none", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ results: [{ id: "b", similarity: 0.9, typeId: "bottle", typeName: "Bottles" }, { id: "a", similarity: 0.8 }] })));
    const { products } = await searchByImage(new Array(512).fill(0.1));
    expect(products.map((p) => [p.typeId, p.typeName])).toEqual([["bottle", "Bottles"], [null, null]]);
  });
  it("carries the restricted flag and treats anything but true as not restricted", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ results: [{ id: "a", similarity: 0.9, restricted: true }, { id: "b", similarity: 0.8 }] })));
    const { products } = await searchByImage(new Array(512).fill(0.1));
    expect(products.map((p) => p.restricted)).toEqual([true, false]);
  });
  it("keeps the order and similarity from the server and drops unknown ids", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ results: [{ id: "b", similarity: 0.9 }, { id: "zz", similarity: 0.8 }, { id: "a", similarity: 0.5 }] })));
    const { products } = await searchByImage(new Array(512).fill(0.1));
    expect(products.map((p) => [p.id, p.similarity])).toEqual([["b", 0.9], ["a", 0.5]]);
  });

  it("sends crop embeddings only when there are some", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(JSON.stringify({ results: [] })));
    await searchByImage([1]);
    expect(JSON.parse(spy.mock.calls.at(-1)[1].body)).not.toHaveProperty("crops");
    await searchByImage([1], { crops: [[2], [3]] });
    expect(JSON.parse(spy.mock.calls.at(-1)[1].body).crops).toEqual([[2], [3]]);
  });

  it("returns an empty list when nothing is close", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ results: [] })));
    expect(await searchByImage([1])).toEqual({ products: [], demo: false });
  });

  it("throws when the endpoint fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 502 }));
    await expect(searchByImage([1])).rejects.toThrow("image_search_502");
  });
});
