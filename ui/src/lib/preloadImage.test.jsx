import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _resetPreloads, preloadImage } from "./preloadImage.js";

let made;
beforeEach(() => {
  _resetPreloads();
  made = [];
  vi.stubGlobal("Image", class { constructor() { made.push(this); } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const args = { src: "https://x/w_1200/a", srcSet: "https://x/w_480/a 480w, https://x/w_800/a 800w", sizes: "100vw" };

describe("preloadImage", () => {
  it("gives the early image the real image's srcset and sizes, so the browser picks the same file", () => {
    preloadImage(args);
    expect(made).toHaveLength(1);
    expect(made[0].srcset).toBe(args.srcSet);
    expect(made[0].sizes).toBe("100vw");
    expect(made[0].src).toBe(args.src);
  });
  it("asks once per file, while it is loading and after it has loaded", () => {
    preloadImage(args);
    preloadImage(args);
    expect(made).toHaveLength(1);
    made[0].onload();
    preloadImage(args);
    expect(made).toHaveLength(1);
  });
  it("tries again after a failure", () => {
    preloadImage(args);
    made[0].onerror();
    preloadImage(args);
    expect(made).toHaveLength(2);
  });
  it("does nothing when the visitor saves data or is on 2g", () => {
    vi.stubGlobal("navigator", { connection: { saveData: true } });
    preloadImage(args);
    vi.stubGlobal("navigator", { connection: { effectiveType: "2g" } });
    preloadImage({ ...args, src: "https://x/other" });
    expect(made).toHaveLength(0);
  });
  it("ignores a missing url", () => {
    preloadImage({ src: "" });
    expect(made).toHaveLength(0);
  });
});
