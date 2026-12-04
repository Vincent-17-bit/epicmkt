import { describe, expect, it } from "vitest";
import { mergeSupport } from "./siteContact.js";

describe("mergeSupport", () => {
  const base = { phone: "0700", whatsapp: "", email: "env@x.test" };
  it("lets the admin's saved details win and keeps the rest", () => {
    expect(mergeSupport({ phone: " 0711 ", email: "a@b.test" }, base)).toEqual({ phone: "0711", whatsapp: "", email: "a@b.test" });
  });
  it("ignores blanks and non-text", () => {
    expect(mergeSupport({ phone: "", email: 5 }, base)).toEqual(base);
    expect(mergeSupport(null, base)).toEqual(base);
  });
});
