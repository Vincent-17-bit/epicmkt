import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { onnxSource, scriptHashes, scriptPolicy, TURNSTILE } from "../build/cspMeta.js";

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
  it("still caches built files for a year", () => {
    expect(headersFor("/assets/(.*)")["Cache-Control"]).toContain("immutable");
  });
});

const sha = (s) => `'sha256-${createHash("sha256").update(s).digest("base64")}'`;
const pathHeaders = (path) =>
  Object.fromEntries(config.headers.filter((h) => new RegExp(`^${h.source}$`).test(path)).flatMap((h) => h.headers.map((x) => [x.key, x.value])));
const directive = (csp, name) => csp.split("; ").find((d) => d.startsWith(`${name} `));

describe("the inline script list written into the page", () => {
  it("hashes inline scripts only, not files or JSON data", () => {
    const html = '<script>a()</script><script type="module" src="/x.js"></script><script type="application/ld+json">{}</script><script type="module">b()</script>';
    expect(scriptHashes(html)).toEqual([sha("a()"), sha("b()")]);
  });

  it("never allows every inline script, or the whole of jsDelivr", () => {
    const policy = scriptPolicy("<script>a()</script>", onnxSource());
    expect(policy).not.toContain("unsafe-inline");
    expect(policy).toContain(TURNSTILE);
    expect(onnxSource()).toMatch(/^https:\/\/cdn\.jsdelivr\.net\/npm\/onnxruntime-web@[\w.-]+\/dist\/$/);
  });
});

describe("the buyer site's security headers", () => {
  it("keeps popups working", () => {
    expect(pathHeaders("/b/shop")["Cross-Origin-Opener-Policy"]).toBe("same-origin-allow-popups");
  });

  it.each(["/", "/b/shop", "/preview/item", "/api/browse"])("are all sent on %s, and the policy is enforced", (path) => {
    const h = pathHeaders(path);
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["Permissions-Policy"]).toContain("geolocation=(self)");
    expect(h["Content-Security-Policy"]).toContain("object-src 'none'");
    expect(h["Content-Security-Policy-Report-Only"]).toBeUndefined();
  });

  it("lets nobody frame a page, except the seller site framing the preview", () => {
    expect(directive(pathHeaders("/b/shop")["Content-Security-Policy"], "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(pathHeaders("/b/shop")["X-Frame-Options"]).toBe("DENY");
    expect(directive(pathHeaders("/preview/item")["Content-Security-Policy"], "frame-ancestors")).toBe("frame-ancestors 'self' https://epicmkt-seller.vercel.app");
    expect(pathHeaders("/preview/item")["X-Frame-Options"]).toBeUndefined();
  });
});
