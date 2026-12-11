// Embeds product photos for image search. Run after deploys and on a schedule; safe to run twice.
//
//   node --env-file=scripts/.env scripts/index-product-images.mjs [--limit=200]
//
// Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY; VITE_CLOUDINARY_CLOUD_NAME for Cloudinary photos.
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { CLIPVisionModelWithProjection, AutoProcessor, RawImage } from "@huggingface/transformers";
import { imageUrl } from "../shared/src/seller/images.js";
import { MODEL, indexImages } from "./lib/image-index.mjs";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (scripts/.env).");
  process.exit(1);
}
const batch = Number(process.argv.find((a) => a.startsWith("--limit="))?.slice(8)) || 200;
const cloudName = process.env.VITE_CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUD_NAME || "";
const db = createClient(url, key, { auth: { persistSession: false } });

const [modelId, dtype] = MODEL.split(":");
const model = await CLIPVisionModelWithProjection.from_pretrained(modelId, { dtype });
const processor = await AutoProcessor.from_pretrained(modelId);

const SIDE = 224;
const squareRaw = async (buffer) => {
  const { data, info } = await sharp(buffer)
    .rotate()
    .flatten({ background: "#ffffff" })
    .resize(SIDE, SIDE, { fit: "contain", background: "#ffffff" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return new RawImage(new Uint8ClampedArray(data), info.width, info.height, 3);
};

const embed = async (buffer) => {
  const inputs = await processor(await squareRaw(buffer));
  const { image_embeds } = await model(inputs);
  const values = Array.from(image_embeds.data);
  const norm = Math.sqrt(values.reduce((s, v) => s + v * v, 0));
  return values.map((v) => v / norm);
};

const out = await indexImages({
  db: {
    async listMissing(m, limit) {
      const { data, error } = await db.rpc("items_missing_embeddings", { p_model: m, p_limit: limit });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
    async save(rows) {
      const { error } = await db.from("item_image_embeddings").upsert(rows, { onConflict: "item_id,image_path" });
      if (error) throw new Error(error.message);
    }
  },
  urlFor: (path) => imageUrl(path, { cloudName, supabaseUrl: url, width: 512 }),
  async download(u) {
    const res = await fetch(u, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`http ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  },
  embed,
  batch,
  log: (line) => console.log(line)
});
console.log(`done: ${out.saved} photos saved for ${out.items} items, ${out.failed} skipped`);
