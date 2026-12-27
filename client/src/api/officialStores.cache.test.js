import { beforeEach, describe, expect, it } from "vitest";
import { officialFrom, isOfficialItem, peekOfficialStores } from "./officialStores.js";

describe("official stores cache", () => {
  beforeEach(() => localStorage.clear());

  it("is empty before anything was stored", () => {
    expect(isOfficialItem(peekOfficialStores(), "s1", "Nike")).toBe(false);
  });

  it("is read back from the last visit so labels need no wait", () => {
    localStorage.setItem("epic-official-stores", JSON.stringify([{ business_id: "s1", brand: null }]));
    expect(isOfficialItem(peekOfficialStores(), "s1", "Anything")).toBe(true);
  });

  it("ignores damaged storage", () => {
    localStorage.setItem("epic-official-stores", "{");
    expect(peekOfficialStores()).toEqual(officialFrom([]));
  });
});
