import { afterEach, describe, expect, it, vi } from "vitest";
import { activeTab, pastHero, dismissStrip, followPlaceholder, scrollToTarget, stripDismissed, stripText, tabsFor } from "./storeShell.js";

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("offer strip dismissal", () => {
  it("is remembered per store", () => {
    expect(stripDismissed("a")).toBe(false);
    dismissStrip("a");
    expect(stripDismissed("a")).toBe(true);
    expect(stripDismissed("b")).toBe(false);
  });

  it("survives storage that throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(stripDismissed("a")).toBe(false);
    expect(() => dismissStrip("a")).not.toThrow();
  });

  it("shows only the first line of the announcement", () => {
    expect(stripText({ announcement: "  10% off today\nmore  " })).toBe("10% off today");
    expect(stripText({ announcement: null })).toBe("");
    expect(stripText({})).toBe("");
  });
});

describe("tabs", () => {
  it("hides Offers when the shop has none", () => {
    expect(tabsFor({ hasOffers: false }).map((t) => t.key)).toEqual(["products", "about"]);
    expect(tabsFor({ hasOffers: true }).map((t) => t.key)).toEqual(["offers", "products", "about"]);
  });

  it("targets the section ids that exist on the page", () => {
    expect(tabsFor({ hasOffers: true }).map((t) => t.target)).toEqual(["offers", "services", "about"]);
  });

  it("marks the last section whose top passed the line", () => {
    const tabs = tabsFor({ hasOffers: true });
    expect(activeTab(tabs, { offers: 400, services: 900, about: 1500 }, 100)).toBe("offers");
    expect(activeTab(tabs, { offers: -300, services: 50, about: 1500 }, 100)).toBe("products");
    expect(activeTab(tabs, { offers: -900, services: -500, about: 20 }, 100)).toBe("about");
  });

  it("picks by section position, not tab order", () => {
    const tabs = tabsFor({ hasOffers: true });
    expect(activeTab(tabs, { offers: -400, services: 100, about: 3000 }, 120)).toBe("products");
  });

  it("scrolls to a target minus the offset, and reports a missing one", () => {
    document.body.innerHTML = '<div id="about"></div>';
    document.getElementById("about").getBoundingClientRect = () => ({ top: 700 });
    const scroll = vi.fn();
    window.scrollTo = scroll;
    expect(scrollToTarget("about", 100)).toBe(true);
    expect(scroll).toHaveBeenCalledWith({ top: 600, behavior: "auto" });
    expect(scrollToTarget("nope", 100)).toBe(false);
  });
});

describe("follow placeholder", () => {
  it("is inert with no count", () => {
    expect(followPlaceholder()).toEqual({ count: null, label: "— followers", disabled: true });
  });
});

describe("past hero", () => {
  it("is true once the hero bottom reaches the sticky offset", () => {
    expect(pastHero(300, 64)).toBe(false);
    expect(pastHero(64, 64)).toBe(true);
    expect(pastHero(-20, 64)).toBe(true);
    expect(pastHero(undefined, 64)).toBe(false);
  });
});
