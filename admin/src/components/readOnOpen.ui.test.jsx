import { afterEach, describe, expect, it } from "vitest";
import { getReadOnOpen, setReadOnOpen } from "../lib/readOnOpen.js";

afterEach(() => {
  setReadOnOpen(true);
  localStorage.clear();
});

describe("mark as read on open", () => {
  it("is on until the admin turns it off, and the choice is remembered", () => {
    localStorage.clear();
    expect(getReadOnOpen()).toBe(true);
    setReadOnOpen(false);
    expect(getReadOnOpen()).toBe(false);
    expect(localStorage.getItem("epicmkt-admin-read-on-open")).toBe("0");
  });
});
