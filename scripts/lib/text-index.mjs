import { DIM, MODEL } from "./image-index.mjs";

const literal = (vector) => `[${vector.join(",")}]`;
const clean = (value) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");

export function buildProductText({ name, brand, category, variants } = {}) {
  const parts = [clean(name), clean(brand), clean(category), ...(Array.isArray(variants) ? variants.map(clean) : [])].filter(Boolean);
  const seen = new Set();
  return parts.filter((p) => (seen.has(p.toLowerCase()) ? false : (seen.add(p.toLowerCase()), true))).join(", ").slice(0, 300);
}

export const typePrompt = (row) => (clean(row.name) ? `a photo of ${clean(row.name).toLowerCase()}` : "");

export async function indexText({ db, embed, model = MODEL, batch = 200, maxBatches = 1000, idKey = "item_id", textOf = buildProductText, log = () => {} }) {
  const stats = { saved: 0, failed: 0 };
  const seen = new Set();
  for (let round = 0; round < maxBatches; round += 1) {
    const rows = (await db.listMissing(model, batch)).filter((r) => !seen.has(`${r[idKey]}|${r.source_hash}`));
    if (!rows.length) break;
    const done = [];
    for (const row of rows) {
      seen.add(`${row[idKey]}|${row.source_hash}`);
      try {
        const text = textOf(row);
        if (!text) throw new Error("no text");
        const vector = await embed(text);
        if (!Array.isArray(vector) || vector.length !== DIM || vector.some((v) => !Number.isFinite(v))) throw new Error("bad vector");
        done.push({ [idKey]: row[idKey], model, source_hash: row.source_hash, embedding: literal(vector) });
      } catch (error) {
        stats.failed += 1;
        log(`skip ${row[idKey]}: ${error.message}`);
      }
    }
    if (done.length) {
      await db.save(done);
      stats.saved += done.length;
    }
    log(`batch ${round + 1}: ${done.length} saved, ${rows.length - done.length} skipped`);
  }
  return stats;
}
