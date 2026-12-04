import { describe, expect, it } from "vitest";
import { mergeSupport } from "./siteContact.js";

describe("mergeSupport", () => {
  const base = { phone: "0700", whatsapp: "", email: "env@x.test", hours: "", town: "Kisumu" };
  it("lets the admin's saved details win and keeps the rest", () => {
    expect(mergeSupport({ phone: " 0711 ", email: "a@b.test", hours: "8 to 6" }, base)).toEqual({ phone: "0711", whatsapp: "", email: "a@b.test", hours: "8 to 6", town: "Kisumu" });
  });
  it("ignores blanks and non-text", () => {
    expect(mergeSupport({ phone: "", email: 5 }, base)).toEqual(base);
    expect(mergeSupport(null, base)).toEqual(base);
  });
});
