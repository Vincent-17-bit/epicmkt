import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { IMAGE_EMBEDDING_DIM, IMAGE_MODEL, IMAGE_MODEL_DTYPE, IMAGE_MODEL_ID, parseModelKey } from "../../shared/src/imageSearchModel.js";
import { EMBEDDING_DIM, MODEL_DTYPE, MODEL_ID, MODEL_KEY } from "../../client/api/_lib/model.js";
import { SIDE as SERVER_SIDE } from "../../client/api/_lib/embedServer.js";
import { SIDE as NODE_SIDE } from "./image-embed-node.mjs";
import { visionFile } from "./image-compare.mjs";
import { modelFiles } from "./image-model-files.mjs";

const read = (rel) => readFile(new URL(rel, import.meta.url), "utf8");

test("server, indexers and phone agree on one model, precision and size", () => {
  assert.deepEqual([MODEL_ID, MODEL_DTYPE, EMBEDDING_DIM], [IMAGE_MODEL_ID, IMAGE_MODEL_DTYPE, IMAGE_EMBEDDING_DIM]);
  assert.equal(MODEL_KEY, IMAGE_MODEL);
  assert.deepEqual(parseModelKey(IMAGE_MODEL), { id: IMAGE_MODEL_ID, dtype: IMAGE_MODEL_DTYPE });
  assert.equal(SERVER_SIDE, NODE_SIDE);
});

test("the server fetches the file for the configured precision", () => {
  assert.equal(modelFiles(IMAGE_MODEL_DTYPE).at(-1), visionFile(IMAGE_MODEL_DTYPE));
});

test("the indexer cache key comes from the configured model", async () => {
  const flow = await read("../../.github/workflows/index-images.yml");
  assert.match(flow, /key: image-model-\$\{\{ steps\.model\.outputs\.key \}\}/);
  assert.match(flow, /imageSearchModel\.js/);
  assert.doesNotMatch(flow, /clip-vit|mobileclip/);
});

test("the server build fetches through the shared constants", async () => {
  const fetcher = await read("../fetch-image-model.mjs");
  assert.match(fetcher, /modelFiles\(IMAGE_MODEL_DTYPE\)/);
  assert.doesNotMatch(fetcher, /quantized|Xenova\//);
});
