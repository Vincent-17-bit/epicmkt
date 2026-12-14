import test from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { BEST_MARGIN, STRONG, clean, describe, searchLive, tryPhoto } from "./image-try.mjs";

const names = new Map([["a", "Tee"], ["b", "Mug"], ["c", "Vitamin C"], ["d", "Tee Red"], ["e", "Tee Blue"]]);

test("the thresholds match the ones the shop page uses", async () => {
  const source = await readFile(new URL("../../client/src/api/products/imageSearch.js", import.meta.url), "utf8");
  assert.match(source, new RegExp(`STRONG = ${STRONG}\\b`));
  assert.match(source, new RegExp(`BEST_MARGIN = ${BEST_MARGIN}\\b`));
});

test("a clear lead is a Best match, and a variant is named", () => {
  const out = describe([{ id: "a", similarity: 0.95, variantParam: "red" }, { id: "b", similarity: 0.6 }], names);
  assert.match(out, /Best match "Tee" \(opens variant red\)/);
  assert.match(out, /1\. 0\.950  Tee/);
});

test("nothing found says so", () => {
  assert.match(describe([], names), /No matching products/);
});

test("a restricted top result highlights nothing", () => {
  const out = describe([{ id: "c", similarity: 0.95, restricted: true }], names);
  assert.match(out, /only Similar with the strength notice/);
  assert.match(out, /\[restricted\]/);
});

test("sizes or colours of one product give a list, not a Best match", () => {
  assert.match(describe([{ id: "d", similarity: 0.95 }, { id: "e", similarity: 0.92 }], names), /no Best match/);
});

test("long answers are cut to eight lines", () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ id: `x${i}`, similarity: 0.9 - i * 0.01 }));
  assert.match(describe(many, names), /\.\.\. 4 more/);
});

test("the site address is cleaned and a failing site is reported", async () => {
  assert.equal(clean("https://x.test//"), "https://x.test");
  await assert.rejects(searchLive({ site: "https://x.test", embedding: [1], send: async () => ({ ok: false, status: 503 }) }), /answered 503/);
});

test("tryPhoto embeds the file, calls the site and describes the answer", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "try-"));
  const file = path.join(dir, "p.jpg");
  await writeFile(file, Buffer.from([1, 2, 3]));
  let body = null;
  const out = await tryPhoto({
    file,
    site: "https://x.test",
    embed: async () => [0.5, 0.5],
    names: async () => names,
    send: async (url, init) => {
      body = { url, ...JSON.parse(init.body) };
      return { ok: true, status: 200, json: async () => ({ results: [{ id: "a", similarity: 0.9 }] }) };
    }
  });
  assert.equal(body.url, "https://x.test/api/image-search");
  assert.deepEqual(body.embedding, [0.5, 0.5]);
  assert.match(out.text, /Best match "Tee"/);
});
