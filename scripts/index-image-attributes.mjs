// Adds colours and auto-tags to indexed products. Run after index-product-images.mjs; safe to run twice.
//
//   node --env-file=scripts/.env scripts/index-image-attributes.mjs [--limit=200]
//
// Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY; VITE_CLOUDINARY_CLOUD_NAME for Cloudinary photos.
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { imageUrl } from "../shared/src/seller/images.js";
import { MODEL } from "./lib/image-index.mjs";
import { colorsOfPhoto, ensureVocab, indexAttributes } from "./lib/image-attributes.mjs";
import { createTextEmbedder } from "./lib/text-embed-node.mjs";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (scripts/.env).");
  process.exit(1);
}
const batch = Number(process.argv.find((a) => a.startsWith("--limit="))?.slice(8)) || 200;
const cloudName = process.env.VITE_CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUD_NAME || "";
const db = createClient(url, key, { auth: { persistSession: false } });
const fail = (error) => {
  if (error) throw new Error(error.message);
};

const [modelId, dtype] = MODEL.split(":");
const embedText = await createTextEmbedder({ modelId, dtype });

await ensureVocab({
  db: {
    async listVocab(model) {
      const { data, error } = await db.from("image_tag_vocab").select("tag").eq("model", model);
      fail(error);
      return (data ?? []).map((r) => r.tag);
    },
    async saveVocab(rows) {
      fail((await db.from("image_tag_vocab").upsert(rows, { onConflict: "tag,model" })).error);
    }
  },
  embedText,
  model: MODEL,
  log: (line) => console.log(line)
});

const out = await indexAttributes({
  db: {
    async listMissing(model, limit) {
      const { data, error } = await db.rpc("items_missing_attributes", { p_model: model, p_limit: limit });
      fail(error);
      return data ?? [];
    },
    async save(itemId, model, colors) {
      fail((await db.rpc("save_image_attributes", { p_item_id: itemId, p_model: model, p_colors: colors })).error);
    }
  },
  urlFor: (path) => imageUrl(path, { cloudName, supabaseUrl: url, width: 512 }),
  async download(u) {
    const res = await fetch(u, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`http ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  },
  colorsOf: (buffer) => colorsOfPhoto(buffer, { sharp }),
  model: MODEL,
  batch,
  log: (line) => console.log(line)
});
console.log(`done: ${out.saved} products tagged, ${out.failed} skipped`);
