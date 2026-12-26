import { afterEach, describe, expect, it } from "vitest";
import { earlyBrowseScript } from "../../../build/earlyBrowseScript.js";
import { FEATURED_POOL } from "../../lib/showcase.js";
import { rotationWindowSeed } from "../../lib/rotation.js";
import { canonicalQuery } from "../../../api/_lib/browseParams.js";
import { takeEarlyBrowse } from "./early.js";

function run(pathname) {
  const code = earlyBrowseScript({ pool: FEATURED_POOL }).replace(/^<script>/, "").replace(/<\/script>$/, "");
  const win = {};
  const asked = [];
  const fetch = (url) => {
    asked.push(url);
    return Promise.resolve({ ok: true, headers: { get: () => "application/json" }, json: () => Promise.resolve({ url }) });
  };
  new Function("location", "window", "fetch", "sessionStorage", "Date", code)({ pathname }, win, fetch, globalThis.sessionStorage, Date);
  return { win, asked };
}

afterEach(() => {
  delete window.__epicBrowse;
  sessionStorage.clear();
});

describe("early browse script", () => {
  it("asks for the categories and the featured pool on the home page, with exactly the addresses the app uses", () => {
    const { asked } = run("/");
    expect(asked).toHaveLength(2);
    expect(asked[0]).toBe(`/api/browse?${canonicalQuery("categories", {})}`);
    expect(asked[1]).toBe(`/api/browse?${canonicalQuery("featured", { limit: FEATURED_POOL, seed: rotationWindowSeed() })}`);
  });
  it("asks for nothing on other pages", () => {
    expect(run("/b/mama").asked).toHaveLength(0);
    expect(run("/search").asked).toHaveLength(0);
  });
  it("hands each answer over once", async () => {
    window.__epicBrowse = { "op=categories": { sent: Date.now(), promise: Promise.resolve([1]) } };
    expect(await takeEarlyBrowse("op=categories")).toEqual([1]);
    expect(await takeEarlyBrowse("op=categories")).toBeNull();
  });
  it("ignores an answer that is too old or failed", async () => {
    window.__epicBrowse = { a: { sent: Date.now() - 60_000, promise: Promise.resolve([1]) }, b: { sent: Date.now(), promise: Promise.resolve(null) } };
    expect(await takeEarlyBrowse("a")).toBeNull();
    expect(await takeEarlyBrowse("b")).toBeNull();
  });
});
