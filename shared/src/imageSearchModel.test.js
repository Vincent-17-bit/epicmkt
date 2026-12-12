import { test } from "node:test";
import assert from "node:assert/strict";
import { IMAGE_EMBEDDING_DIM, IMAGE_MODEL, IMAGE_MODEL_DTYPE, IMAGE_MODEL_ID, modelKey, parseModelKey } from "./imageSearchModel.js";

test("the default model key joins id and dtype", () => {
  assert.equal(IMAGE_MODEL, `${IMAGE_MODEL_ID}:${IMAGE_MODEL_DTYPE}`);
  assert.equal(IMAGE_EMBEDDING_DIM, 512);
  assert.equal(modelKey("a/b", "fp16"), "a/b:fp16");
});

test("parseModelKey reads id and dtype and defaults the dtype", () => {
  assert.deepEqual(parseModelKey("Xenova/clip-vit-base-patch16:fp16"), { id: "Xenova/clip-vit-base-patch16", dtype: "fp16" });
  assert.deepEqual(parseModelKey("Xenova/clip-vit-base-patch16"), { id: "Xenova/clip-vit-base-patch16", dtype: IMAGE_MODEL_DTYPE });
});

test("parseModelKey rejects malformed keys", () => {
  for (const bad of ["", null, undefined, "nomodel", "a/b:weird", "a/b/c:q8", "../x:q8"]) assert.equal(parseModelKey(bad), null);
});
