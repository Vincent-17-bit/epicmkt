import path from "node:path";
import { fileURLToPath } from "node:url";
import { access } from "node:fs/promises";
import sharp from "sharp";
import { loadServerModel, embedViews, SIDE } from "../client/api/_lib/embedServer.js";
import { createEmbedder } from "./lib/image-embed-node.mjs";
import { IMAGE_MODEL_DTYPE, IMAGE_MODEL_ID } from "../shared/src/imageSearchModel.js";
import { modelFiles } from "./lib/image-model-files.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "client", "api", "_model");
console.log(`model ${IMAGE_MODEL_ID}:${IMAGE_MODEL_DTYPE}`);
for (const file of modelFiles(IMAGE_MODEL_DTYPE)) {
  await access(path.join(root, IMAGE_MODEL_ID, file));
  console.log(`present ${file}`);
}
const raw = Buffer.alloc(SIDE * SIDE * 3);
for (let y = 0; y < SIDE; y += 1) {
  for (let x = 0; x < SIDE; x += 1) {
    const i = (y * SIDE + x) * 3;
    raw[i] = (x * 255) / SIDE;
    raw[i + 1] = (y * 255) / SIDE;
    raw[i + 2] = ((x + y) * 255) / (2 * SIDE);
  }
}
const png = await sharp(raw, { raw: { width: SIDE, height: SIDE, channels: 3 } }).png().toBuffer();
const started = performance.now();
const [serverVec] = await embedViews([raw], loadServerModel({ root }));
const serverMs = performance.now() - started;
const embed = await createEmbedder({ modelId: IMAGE_MODEL_ID, dtype: IMAGE_MODEL_DTYPE });
const evalVec = await embed(png);
const dot = serverVec.reduce((s, v, i) => s + v * evalVec[i], 0);
console.table([{ dim: serverVec.length, finite: serverVec.every(Number.isFinite), unit: Math.abs(Math.hypot(...serverVec) - 1) < 1e-4, cosine_server_vs_eval: dot.toFixed(5), first_embed_ms: serverMs.toFixed(0) }]);
console.log(dot > 0.999 && serverVec.length === 512 ? "PREFLIGHT OK" : "PREFLIGHT FAILED");
