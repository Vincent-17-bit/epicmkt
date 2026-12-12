import { createClient } from "@supabase/supabase-js";
import { MODEL } from "./lib/image-index.mjs";
import { createTextEmbedder } from "./lib/text-embed-node.mjs";
import { indexText } from "./lib/text-index.mjs";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (scripts/.env).");
  process.exit(1);
}
const batch = Number(process.argv.find((a) => a.startsWith("--limit="))?.slice(8)) || 200;
const db = createClient(url, key, { auth: { persistSession: false } });
const [modelId, dtype] = MODEL.split(":");
const embed = await createTextEmbedder({ modelId, dtype });

const out = await indexText({
  db: {
    async listMissing(m, limit) {
      const { data, error } = await db.rpc("items_missing_text", { p_model: m, p_limit: limit });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
    async save(rows) {
      const { error } = await db.from("item_text_embeddings").upsert(rows, { onConflict: "item_id" });
      if (error) throw new Error(error.message);
    }
  },
  embed,
  model: MODEL,
  batch,
  log: (line) => console.log(line)
});
console.log(`done: ${out.saved} products embedded, ${out.failed} skipped`);
