import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { PASSES, bigPhoto, formatLatency, latencyReport, measure } from "./image-latency.mjs";

test("measure reports the median and the slowest run", async () => {
  let n = 0;
  const out = await measure(async () => {
    n += 1;
    await new Promise((resolve) => setTimeout(resolve, n === 3 ? 30 : 1));
  }, 5);
  assert.equal(out.runs, 5);
  assert.ok(out.maxMs >= 25);
  assert.ok(out.medianMs < out.maxMs);
});

test("bigPhoto is 4000x3000 by default", async () => {
  const meta = await sharp(await bigPhoto()).metadata();
  assert.deepEqual([meta.width, meta.height], [4000, 3000]);
});

test("latencyReport downscales the photo, times one pass and estimates the whole search", async () => {
  const photo = await bigPhoto(1200, 900);
  let seen = null;
  const report = await latencyReport({
    photo,
    runs: 3,
    embed: async (buffer) => {
      seen = await sharp(buffer).metadata();
      return new Array(512).fill(0.1);
    }
  });
  assert.ok(Math.max(seen.width, seen.height) <= 512);
  assert.equal(report.passes, PASSES);
  assert.ok(report.estimateMs >= report.downscale.medianMs);
  assert.match(formatLatency(report), /whole search \(8 passes\)/);
});
