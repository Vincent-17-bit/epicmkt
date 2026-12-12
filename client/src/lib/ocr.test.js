import { afterEach, describe, expect, it, vi } from "vitest";
import { readText, resetOcr } from "./ocr.js";

afterEach(() => resetOcr());

const worker = (text) => ({ recognize: vi.fn(async () => ({ data: { text } })), terminate: vi.fn() });

describe("readText", () => {
  it("returns nothing without loading the engine when there is no image", async () => {
    const load = vi.fn();
    expect(await readText(null, { load })).toBe("");
    expect(load).not.toHaveBeenCalled();
  });

  it("loads the engine on first use only and reuses the worker", async () => {
    const w = worker("YETI Rambler");
    const create = vi.fn(async () => w);
    const load = vi.fn(async () => ({ createWorker: create }));
    expect(await readText("a", { load })).toBe("YETI Rambler");
    expect(await readText("b", { load })).toBe("YETI Rambler");
    expect(load).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith("eng");
    expect(w.recognize).toHaveBeenCalledTimes(2);
  });

  it("accepts a default-exported engine", async () => {
    const w = worker("x");
    const load = async () => ({ default: { createWorker: async () => w } });
    expect(await readText("a", { load })).toBe("x");
  });

  it("retries loading after a failed load", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ createWorker: async () => worker("ok") });
    await expect(readText("a", { load })).rejects.toThrow("offline");
    expect(await readText("a", { load })).toBe("ok");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("gives up when recognition takes too long", async () => {
    const w = { recognize: () => new Promise(() => {}), terminate: vi.fn() };
    await expect(readText("a", { load: async () => ({ createWorker: async () => w }), timeoutMs: 10 })).rejects.toThrow("ocr_timeout");
  });

  it("returns an empty string when no text comes back", async () => {
    const w = { recognize: async () => ({ data: {} }), terminate: vi.fn() };
    expect(await readText("a", { load: async () => ({ createWorker: async () => w }) })).toBe("");
  });
});
