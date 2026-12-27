import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f) => readFileSync(resolve(process.cwd(), f), "utf8").replace(/\r\n/g, "\n");
const rules = JSON.parse(read("vercel.json")).headers;
const headers = Object.fromEntries(rules.find((r) => r.source === "/(.*)").headers.map((h) => [h.key, h.value]));
const policy = Object.fromEntries(headers["Content-Security-Policy"].split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1)]));

describe("seller site security headers", () => {
  it("cannot be framed by another site", () => {
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(policy["frame-ancestors"]).toEqual(["'none'"]);
  });

  it("runs only its own scripts, plus the theme script in index.html", () => {
    const inline = [...read("index.html").matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
    expect(inline).toHaveLength(1); // edited it? put the new hash in vercel.json
    expect(policy["script-src"]).toEqual(["'self'", ...inline]);
    expect(policy["object-src"]).toEqual(["'none'"]);
  });

  it("sends the other protections, and a referrer that the map tiles accept", () => {
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Permissions-Policy"]).toContain("geolocation=(self)");
  });
});
