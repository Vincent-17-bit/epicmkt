import { test } from "node:test";
import assert from "node:assert/strict";
import { DIM } from "./image-eval.mjs";
import { compareModels, embedPhotos, formatComparison, modelDownloadBytes, verdict, visionFile } from "./image-compare.mjs";

const unit = (i, tilt = 0) => {
  const v = new Array(DIM).fill(0);
  v[i] = 1;
  v[i + 1] = tilt;
  return v;
};

test("visionFile maps dtype to the onnx file name", () => {
  assert.equal(visionFile("q8"), "onnx/vision_model_quantized.onnx");
  assert.equal(visionFile("fp32"), "onnx/vision_model.onnx");
  assert.equal(visionFile("nope"), null);
});

test("modelDownloadBytes reads the vision file size from the listing", async () => {
  const seen = [];
  const fetchJson = async (url) => (seen.push(url), [{ path: "onnx/text_model_quantized.onnx", size: 1 }, { path: "onnx/vision_model_quantized.onnx", size: 100, lfs: { size: 88000000 } }]);
  assert.equal(await modelDownloadBytes("Xenova/clip-vit-base-patch16:q8", fetchJson), 88000000);
  assert.equal(seen[0], "https://huggingface.co/api/models/Xenova/clip-vit-base-patch16/tree/main/onnx");
  assert.equal(await modelDownloadBytes("Xenova/clip-vit-base-patch16:fp16", fetchJson), null);
  assert.equal(await modelDownloadBytes("bad", fetchJson), null);
});

test("embedPhotos times only the embedding and counts failures", async () => {
  let t = 0;
  const now = () => t;
  const out = await embedPhotos({
    photos: [{ itemId: "a", path: "1", url: "u1" }, { itemId: "a", path: "2", url: "bad" }, { itemId: "b", path: "3", url: "u3" }],
    download: async (u) => {
      t += 1000;
      if (u === "bad") throw new Error("x");
      return u;
    },
    embed: async () => {
      t += 50;
      return unit(0);
    },
    now
  });
  assert.equal(out.rows.length, 2);
  assert.equal(out.failed, 1);
  assert.equal(out.msPerPhoto, 50);
});

test("compareModels scores each model on the same photos and downloads each photo once", async () => {
  const photos = [
    { itemId: "a", path: "a1", url: "ua1" },
    { itemId: "a", path: "a2", url: "ua2" },
    { itemId: "b", path: "b1", url: "ub1" },
    { itemId: "b", path: "b2", url: "ub2" }
  ];
  let downloads = 0;
  const good = async (buf) => unit(buf.startsWith("ua") ? 0 : 10);
  const weak = async () => unit(0);
  const results = await compareModels({
    photos,
    models: [{ key: "base:q8", embed: weak, downloadBytes: 50 * 1048576 }, { key: "big:q8", embed: good, downloadBytes: 90 * 1048576 }],
    download: async (u) => (downloads += 1, u)
  });
  assert.equal(downloads, 4);
  assert.equal(results[0].summary.top1, 0.5);
  assert.equal(results[1].summary.top1, 1);
  assert.match(formatComparison(results), /big:q8.*100\.0%.*90 MB/);
});

test("verdict adopts only a clear gain within the download budget", () => {
  const row = (key, top1, mb) => ({ key, downloadBytes: mb === null ? null : mb * 1048576, msPerPhoto: 1, summary: { top1, top5: 1 } });
  assert.deepEqual(verdict([row("a", 0.6, 50), row("b", 0.7, 90)]), { adopt: true, key: "b" });
  assert.deepEqual(verdict([row("a", 0.6, 50), row("b", 0.61, 90)]), { adopt: false, key: "a" });
  assert.deepEqual(verdict([row("a", 0.6, 50), row("b", 0.9, 400)]), { adopt: false, key: "a" });
  assert.deepEqual(verdict([row("a", 0.6, 50), row("b", 0.9, null)]), { adopt: false, key: "a" });
});
