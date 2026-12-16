import { test } from "node:test";
import assert from "node:assert/strict";
import { modelFiles } from "./image-model-files.mjs";

test("modelFiles follows the precision", () => {
  assert.deepEqual(modelFiles("q8"), ["config.json", "preprocessor_config.json", "onnx/vision_model_quantized.onnx"]);
  assert.deepEqual(modelFiles("fp32"), ["config.json", "preprocessor_config.json", "onnx/vision_model.onnx"]);
  assert.deepEqual(modelFiles("fp16").at(-1), "onnx/vision_model_fp16.onnx");
});

test("modelFiles refuses an unknown precision", () => {
  assert.throws(() => modelFiles("nope"), /no vision file/);
});
