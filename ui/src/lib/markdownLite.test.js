import { describe, expect, it } from "vitest";
import { isSafeLink, keyPointOf, parseBlocks, parseInline, splitSections } from "./markdownLite.js";
import { contentLocale } from "./contentLocale.js";

describe("markdownLite", () => {
  it("parses bold, italic and safe links; unsafe links become plain text", () => {
    expect(parseInline("a **b** *c* [d](/e)")).toEqual([
      { t: "text", v: "a " }, { t: "strong", v: "b" }, { t: "text", v: " " }, { t: "em", v: "c" }, { t: "text", v: " " }, { t: "link", v: "d", href: "/e" }
    ]);
    expect(parseInline("[x](javascript:alert(1))")[0]).toEqual({ t: "text", v: "x" });
    expect(isSafeLink("//evil.example")).toBe(false);
    expect(isSafeLink("https://ok.example/a")).toBe(true);
  });
  it("parses blocks and lists", () => {
    const b = parseBlocks("## H\n\npara one\nstill one\n\n- a\n- b\n\n1. x\n2. y");
    expect(b.map((x) => x.type)).toEqual(["h2", "p", "ul", "ol"]);
    expect(b[2].items).toHaveLength(2);
  });
  it("splits sections at ## headings with unique ids", () => {
    const s = splitSections("intro\n\n## One\n\nx\n\n## One\n\ny");
    expect(s.map((x) => [x.id, x.title])).toEqual([["intro", ""], ["one", "One"], ["one-2", "One"]]);
  });
  it("splits a key point into title and text", () => {
    expect(keyPointOf("Free for visitors. Costs nothing.")).toEqual({ title: "Free for visitors", text: "Costs nothing." });
  });
  it("derives language and region from a tag without naming a country", () => {
    expect(contentLocale({ lang: "sw-KE" })).toEqual({ locale: "sw", region: "KE" });
    expect(contentLocale({ lang: "", nav: "en" })).toEqual({ locale: "en", region: "" });
    expect(contentLocale({})).toEqual({ locale: "", region: "" });
  });
});
