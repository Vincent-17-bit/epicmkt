import { IMAGE_EMBEDDING_DIM, IMAGE_MODEL } from "../../shared/src/imageSearchModel.js";

export const MODEL = IMAGE_MODEL;
export const DIM = IMAGE_EMBEDDING_DIM;

const literal = (vector) => `[${vector.join(",")}]`;

export async function indexImages({ db, urlFor, download, embed, model = MODEL, batch = 200, maxBatches = 1000, log = () => {} }) {
  const stats = { saved: 0, failed: 0, items: new Set() };
  const seen = new Set();
  for (let round = 0; round < maxBatches; round += 1) {
    const rows = (await db.listMissing(model, batch)).filter((r) => !seen.has(`${r.item_id}|${r.image_path}`));
    if (!rows.length) break;
    const done = [];
    for (const row of rows) {
      seen.add(`${row.item_id}|${row.image_path}`);
      try {
        const url = urlFor(row.image_path);
        if (!url) throw new Error("no url");
        const vector = await embed(await download(url));
        if (!Array.isArray(vector) || vector.length !== DIM || vector.some((v) => !Number.isFinite(v))) throw new Error("bad vector");
        done.push({ item_id: row.item_id, image_path: row.image_path, model, embedding: literal(vector), ...(row.variant_id !== undefined ? { variant_id: row.variant_id } : {}) });
        stats.items.add(row.item_id);
      } catch (error) {
        stats.failed += 1;
        log(`skip ${row.item_id} ${row.image_path}: ${error.message}`);
      }
    }
    if (done.length) {
      await db.save(done);
      stats.saved += done.length;
    }
    log(`batch ${round + 1}: ${done.length} saved, ${rows.length - done.length} skipped`);
  }
  return { saved: stats.saved, failed: stats.failed, items: stats.items.size };
}
