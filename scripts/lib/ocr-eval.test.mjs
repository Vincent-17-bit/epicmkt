import { test } from "node:test";
import assert from "node:assert/strict";
import { DIM, normalize } from "./image-eval.mjs";
import { formatBoost, tuneBoost } from "./ocr-eval.mjs";
import { createOcr, readAll } from "./ocr-node.mjs";

const vec = (i, tilt = 0) => {
  const v = new Array(DIM).fill(0);
  v[i] = 1;
  v[i + 1] = tilt;
  return normalize(v);
};
const row = (itemId, path, v) => ({ itemId, path, vec: v });

const rows = [
  row("yeti", "y1", vec(0)),
  row("yeti", "y2", vec(0, 0.9)),
  row("plain", "p1", vec(0, 0.35)),
  row("plain", "p2", vec(0, 0.4))
];
const info = new Map([["yeti", { name: "Rambler", brand: "Yeti" }], ["plain", { name: "Bottle", brand: null }]]);

test("tuneBoost recommends a boost when the printed brand fixes weak matches", () => {
  const textByPath = new Map([["y1", "YETI"], ["y2", "YETI"], ["p1", ""], ["p2", ""]]);
  const tuned = tuneBoost({ rows, textByPath, info, boosts: [0, 0.2], strong: 0.99 });
  assert.equal(tuned.table[0].queries, 4);
  assert.ok(tuned.table[1].top1 > tuned.table[0].top1);
  assert.equal(tuned.recommended, 0.2);
  assert.match(formatBoost(tuned), /keep OCR_BOOST=0\.2/);
});

test("tuneBoost recommends nothing when text is empty or wrong", () => {
  const textByPath = new Map([["y1", "plain"], ["y2", "xx"], ["p1", "yeti"], ["p2", ""]]);
  const tuned = tuneBoost({ rows, textByPath, info, boosts: [0, 0.2], strong: 0.99 });
  assert.equal(tuned.recommended, 0);
  assert.match(formatBoost(tuned), /does not help/);
});

test("tuneBoost skips photos without OCR text and boosts only weak matches", () => {
  const tuned = tuneBoost({ rows, textByPath: new Map([["y1", "YETI"]]), info, boosts: [0, 0.2], strong: 0.5 });
  assert.equal(tuned.table[0].queries, 1);
  assert.equal(tuned.table[0].top1, tuned.table[1].top1);
});

test("createOcr reads text through the worker and closes it", async () => {
  let closed = false;
  const deps = { createWorker: async (lang) => ({ lang, recognize: async () => ({ data: { text: "BRAND" } }), terminate: () => (closed = true) }) };
  const ocr = await createOcr({ deps });
  assert.equal(await ocr.read(Buffer.from("x")), "BRAND");
  ocr.close();
  assert.equal(closed, true);
});

test("readAll reads up to the limit and counts failures", async () => {
  const photos = [{ path: "a", url: "1" }, { path: "b", url: "bad" }, { path: "c", url: "3" }, { path: "d", url: "4" }];
  const ocr = { read: async (b) => b };
  const out = await readAll(photos, { limit: 3, ocr, download: async (u) => { if (u === "bad") throw new Error("x"); return `t${u}`; } });
  assert.deepEqual([...out.text.entries()], [["a", "t1"], ["c", "t3"]]);
  assert.equal(out.failed, 1);
});
