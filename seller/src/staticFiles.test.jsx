import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// vitest runs from the seller folder.
const read = (p) => readFileSync(resolve(process.cwd(), p), "utf8");
const [spa] = JSON.parse(read("vercel.json")).rewrites;
const rewritten = (path) => new RegExp(`^${spa.source}$`).test(path);

describe("files agents and crawlers ask for", () => {
  it("are real files", () => {
    expect(read("public/robots.txt")).toBe("User-agent: *\nDisallow: /\n");
    expect(read("public/llms.txt")).toMatch(/^# \S/);
    // Lighthouse also wants at least one link.
    expect(read("public/llms.txt")).toMatch(/\[[^\]]+\]\(https:\/\/[^)\s]+\)/);
    const catalog = JSON.parse(read("public/.well-known/ai-catalog.json"));
    expect(catalog.specVersion).toBe("1.0");
    expect(Array.isArray(catalog.entries)).toBe(true);
    expect(existsSync(resolve(process.cwd(), "public/.well-known/ai-catalog.json"))).toBe(true);
  });

  it("a missing file is a 404, not the app", () => {
    for (const path of ["/sitemap.xml", "/.well-known/ard.json", "/assets/old-chunk.js", "/nope.txt"]) expect(rewritten(path), path).toBe(false);
  });

  it("app addresses still load the app", () => {
    for (const path of ["/", "/login", "/admin-access", "/business/catalog/3f2a-9c/edit", "/business/subscription/receipts/abc", "/.well-known/x"]) expect(rewritten(path), path).toBe(true);
  });

  it("the portal stays out of search results, and has a description", () => {
    const html = read("index.html");
    expect(html).toContain('<meta name="robots" content="noindex" />');
    expect(html).toMatch(/<meta name="description" content="[^"]{20,160}" \/>/);
  });
});
