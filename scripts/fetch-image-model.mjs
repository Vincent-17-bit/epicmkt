import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { IMAGE_MODEL_ID } from "../shared/src/imageSearchModel.js";

const FILES = ["config.json", "preprocessor_config.json", "onnx/vision_model_quantized.onnx"];
const target = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "client", "api", "_model", IMAGE_MODEL_ID);

try {
  for (const file of FILES) {
    const res = await fetch(`https://huggingface.co/${IMAGE_MODEL_ID}/resolve/main/${file}`, { redirect: "follow" });
    if (!res.ok) throw new Error(`${file}: ${res.status}`);
    const dest = path.join(target, file);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, Buffer.from(await res.arrayBuffer()));
  }
  console.log(`image model ready in ${target}`);
} catch (error) {
  console.warn(`image model not fetched, server embedding stays off: ${error.message}`);
}
