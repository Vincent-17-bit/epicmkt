import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const config = JSON.parse(readFileSync(resolve(process.cwd(), "vercel.json"), "utf8"));
const headersFor = (source) => Object.fromEntries((config.headers.find((h) => h.source === source)?.headers ?? []).map((h) => [h.key, h.value]));

describe("vercel.json security headers", () => {
  it("refuses framing everywhere except the seller live preview", () => {
    const rule = config.headers.find((h) => h.headers.some((x) => x.key === "X-Frame-Options"));
    expect(rule.headers.find((x) => x.key === "X-Frame-Options").value).toBe("DENY");
    const pattern = new RegExp(`^${rule.source}$`);
    expect(pattern.test("/preview/item")).toBe(false);
    expect(pattern.test("/b/mama-njeri")).toBe(true);
    expect(pattern.test("/")).toBe(true);
  });
  it("keeps popups working and runs the content policy in report-only mode", () => {
    const all = headersFor("/(.*)");
    expect(all["Cross-Origin-Opener-Policy"]).toBe("same-origin-allow-popups");
    expect(all["Content-Security-Policy-Report-Only"]).toContain("default-src 'self'");
    expect(all["Content-Security-Policy"]).toBeUndefined();
  });
  it("still caches built files for a year", () => {
    expect(headersFor("/assets/(.*)")["Cache-Control"]).toContain("immutable");
  });
});
