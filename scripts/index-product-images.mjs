// Embeds product photos for image search. Run after deploys and on a schedule; safe to run twice.
//
//   node --env-file=scripts/.env scripts/index-product-images.mjs [--limit=200] [--augment] [--drop-augmented] [--prune]
//
// Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY; VITE_CLOUDINARY_CLOUD_NAME for Cloudinary photos.
import { createClient } from "@supabase/supabase-js";
import { imageUrl } from "../shared/src/seller/images.js";
import { MODEL, indexImages } from "./lib/image-index.mjs";
import { createEmbedder } from "./lib/image-embed-node.mjs";
import { addAugmentations, planAugmentation, trimAugmentation } from "./lib/image-augment.mjs";
import { runPrune } from "./lib/image-prune.mjs";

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
const embed = await createEmbedder({ modelId, dtype });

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

const augmented = process.argv.includes("--augment");
const dropAugmented = process.argv.includes("--drop-augmented");

async function pages(table, columns, order) {
  const all = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from(table).select(columns);
    for (const col of order) q = q.order(col);
    const { data, error } = await q.range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    all.push(...data);
    if (data.length < 1000) return all;
  }
}

const removeRows = async (rows) => {
  for (const row of rows) {
    const { error } = await db.from("item_image_embeddings").delete().eq("item_id", row.item_id).eq("image_path", row.image_path).eq("model", MODEL);
    if (error) throw new Error(error.message);
  }
};

if (augmented || dropAugmented) {
  const embeddings = await pages("item_image_embeddings", "item_id,image_path,variant_id", ["item_id", "image_path"]);
  if (dropAugmented) {
    const copies = embeddings.filter((e) => e.image_path.includes("#aug:"));
    await removeRows(copies);
    console.log(`dropped ${copies.length} augmented copies`);
  } else {
    const dropped = trimAugmentation({ embeddings });
    await removeRows(dropped);
    const gone = new Set(dropped.map((d) => `${d.item_id}|${d.image_path}`));
    const media = await pages("item_media", "id,item_id,kind,path,sort,created_at", ["item_id", "sort", "created_at", "id"]);
    const targets = planAugmentation({ media, embeddings: embeddings.filter((e) => !gone.has(`${e.item_id}|${e.image_path}`)) });
    const result = await addAugmentations({
      targets,
      download: async (path) => {
        const res = await fetch(imageUrl(path, { cloudName, supabaseUrl: url, width: 512 }), { signal: AbortSignal.timeout(20000) });
        if (!res.ok) throw new Error(`http ${res.status}`);
        return Buffer.from(await res.arrayBuffer());
      },
      embed,
      model: MODEL,
      literal: (vector) => `[${vector.join(",")}]`,
      save: async (rows) => {
        const { error } = await db.from("item_image_embeddings").upsert(rows, { onConflict: "item_id,image_path" });
        if (error) throw new Error(error.message);
      },
      log: (line) => console.log(line)
    });
    console.log(`augmented: ${result.saved} copies saved, ${result.failed} skipped, ${dropped.length} trimmed`);
  }
}

const gone = await runPrune({
  embeddings: await pages("item_image_embeddings", "item_id,image_path", ["item_id", "image_path"]),
  media: await pages("item_media", "item_id,kind,path", ["item_id", "path"]),
  apply: process.argv.includes("--prune"),
  remove: async (row) => {
    const { error } = await db.from("item_image_embeddings").delete().eq("item_id", row.item_id).eq("image_path", row.image_path);
    if (error) throw new Error(error.message);
  }
});
if (gone.blocked) console.log(`prune: ${gone.blocked}`);
else if (gone.removed) console.log(`prune: removed ${gone.removed} embeddings of photos that no longer exist`);
else if (gone.stale) console.log(`prune: ${gone.stale} embeddings belong to photos that no longer exist. Run again with --prune to remove them`);
