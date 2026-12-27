import { beforeEach, describe, expect, it } from "vitest";
import { isHydrationError, shouldHydrate } from "./hydration.js";

const filled = () => {
  const el = document.createElement("div");
  el.innerHTML = "<p>shell</p>";
  return el;
};

describe("hydration gate", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("hydrates a fresh visitor's pre-rendered page", () => {
    expect(shouldHydrate(filled())).toBe(true);
  });

  it("does not hydrate an empty root", () => {
    expect(shouldHydrate(document.createElement("div"))).toBe(false);
  });

  it.each(["epicmkt.currency", "epicmkt.saved.v1", "epicmkt.town", "epicmkt-theme"])("renders fresh when %s is stored", (key) => {
    localStorage.setItem(key, "x");
    expect(shouldHydrate(filled())).toBe(false);
  });

  it("renders fresh when a flash-sale visit was remembered", () => {
    localStorage.setItem("epic-flash-seen:home", "3");
    expect(shouldHydrate(filled())).toBe(false);
  });

  it("renders fresh after one failed hydration in this tab", () => {
    sessionStorage.setItem("epic-no-hydrate", "1");
    expect(shouldHydrate(filled())).toBe(false);
  });

  it("recognises hydration errors, minified or not", () => {
    expect(isHydrationError(new Error("Minified React error #418; visit https://reactjs.org"))).toBe(true);
    expect(isHydrationError(new Error("Hydration failed because the initial UI does not match"))).toBe(true);
    expect(isHydrationError(new Error("Failed to fetch"))).toBe(false);
  });
});
