import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createDb } from "./lib/supabase-db.mjs";
import { imageUrl } from "../shared/src/seller/images.js";
import { MODEL } from "./lib/image-index.mjs";
import { createEmbedder } from "./lib/image-embed-node.mjs";
import { compareModels, formatComparison, modelDownloadBytes, verdict } from "./lib/image-compare.mjs";
import { parseModelKey } from "../shared/src/imageSearchModel.js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (scripts/.env).");
  process.exit(1);
}
const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const keys = [MODEL, ...arg("models", "Xenova/clip-vit-base-patch16:q8,Xenova/mobileclip_s2:q8,Xenova/mobileclip_s0:q8").split(",").map((m) => m.trim()).filter(Boolean)];
const maxPhotos = Number(arg("max-photos", 400)) || 400;
const outDir = arg("out", "scripts/.eval-output");
const cloudName = process.env.VITE_CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUD_NAME || "";
const db = createDb(url, key);

for (const k of keys) {
  if (!parseModelKey(k)) {
    console.error(`Bad model "${k}". Use id:dtype, e.g. Xenova/clip-vit-base-patch16:q8`);
    process.exit(1);
  }
}

const fetchJson = async (u) => (await fetch(u, { signal: AbortSignal.timeout(20000) })).json();
const { data, error } = await db.from("item_image_embeddings").select("item_id,image_path").order("item_id").order("image_path").limit(maxPhotos);
if (error) throw new Error(error.message);
const photos = data.map((r) => ({ itemId: r.item_id, path: r.image_path, url: imageUrl(r.image_path, { cloudName, supabaseUrl: url, width: 512 }) })).filter((p) => p.url);
console.log(`${photos.length} photos, ${keys.length} models`);

const models = [];
for (const k of keys) {
  try {
    const { id, dtype } = parseModelKey(k);
    models.push({ key: k, embed: await createEmbedder({ modelId: id, dtype }), downloadBytes: await modelDownloadBytes(k, fetchJson).catch(() => null) });
  } catch (error) {
    console.warn(`skipping ${k}: ${error.message}`);
  }
}
if (models.length < 2) {
  console.error("Fewer than two models loaded, nothing to compare.");
  process.exit(1);
}

const results = await compareModels({
  photos,
  models,
  async download(u) {
    const res = await fetch(u, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`http ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }
});
console.log(formatComparison(results));
const decision = verdict(results);
console.log(decision.adopt ? `adopt ${decision.key}` : `keep ${decision.key}: no candidate gains 3 points of top-1 within 120 MB`);

await mkdir(outDir, { recursive: true });
const file = path.join(outDir, `model-compare-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
await writeFile(file, JSON.stringify({ createdAt: new Date().toISOString(), decision, results }, null, 2));
console.log(`wrote ${file}`);
