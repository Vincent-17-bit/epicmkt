import { dominantColors } from "../../shared/src/images/imageColor.js";
import { DIM } from "./image-index.mjs";

export const TAGS = [
  "shoe", "sneaker", "sandal", "boot", "dress", "shirt", "jacket", "coat", "trousers", "jeans", "shorts", "skirt", "hat", "bag", "backpack", "wallet",
  "watch", "ring", "necklace", "sunglasses", "phone", "laptop", "tablet", "headphones", "speaker", "camera", "television", "charger", "cable", "lamp",
  "chair", "table", "sofa", "bed", "mattress", "curtain", "pillow", "bottle", "cup", "plate", "pot", "kettle", "blender", "toy", "book", "bicycle",
  "tyre", "tool", "paint", "cosmetics", "perfume", "soap", "medicine", "vitamins", "food", "drink", "fruit", "vegetable"
];

export const tagPrompt = (tag) => `a photo of ${/^[aeiou]/.test(tag) ? "an" : "a"} ${tag}`;

const literal = (vector) => `[${vector.join(",")}]`;

export async function colorsOfPhoto(buffer, { sharp }) {
  const { data } = await sharp(buffer).flatten({ background: "#ffffff" }).removeAlpha().resize(64, 64, { fit: "inside" }).raw().toBuffer({ resolveWithObject: true });
  return dominantColors(data);
}

export async function ensureVocab({ db, embedText, model, tags = TAGS, log = () => {} }) {
  const have = new Set(await db.listVocab(model));
  const rows = [];
  for (const tag of tags.filter((t) => !have.has(t))) {
    const vector = await embedText(tagPrompt(tag));
    if (!Array.isArray(vector) || vector.length !== DIM || vector.some((v) => !Number.isFinite(v))) throw new Error(`bad vector for ${tag}`);
    rows.push({ tag, model, embedding: literal(vector) });
  }
  if (rows.length) await db.saveVocab(rows);
  log(`tag vocabulary: ${rows.length} added, ${have.size} already there`);
  return rows.length;
}

export async function indexAttributes({ db, urlFor, download, colorsOf, model, batch = 200, maxBatches = 1000, log = () => {} }) {
  const stats = { saved: 0, failed: 0 };
  const seen = new Set();
  for (let round = 0; round < maxBatches; round += 1) {
    const rows = (await db.listMissing(model, batch)).filter((r) => !seen.has(r.item_id));
    if (!rows.length) break;
    for (const row of rows) {
      seen.add(row.item_id);
      try {
        const url = urlFor(row.image_path);
        if (!url) throw new Error("no url");
        const colors = await colorsOf(await download(url));
        await db.save(row.item_id, model, colors);
        stats.saved += 1;
      } catch (error) {
        stats.failed += 1;
        log(`skip ${row.item_id}: ${error.message}`);
      }
    }
    log(`batch ${round + 1}: ${stats.saved} saved so far`);
  }
  return stats;
}
