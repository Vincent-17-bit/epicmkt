import { createClient } from "@supabase/supabase-js";
import { MODEL } from "./lib/image-index.mjs";
import { createTextEmbedder } from "./lib/text-embed-node.mjs";
import { indexText, typePrompt } from "./lib/text-index.mjs";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (scripts/.env).");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });
const [modelId, dtype] = MODEL.split(":");
const embed = await createTextEmbedder({ modelId, dtype });

const out = await indexText({
  db: {
    async listMissing(m, limit) {
      const { data, error } = await db.rpc("product_types_missing_text", { p_model: m, p_limit: limit });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
    async save(rows) {
      const { error } = await db.from("product_type_text_embeddings").upsert(rows, { onConflict: "product_type_id" });
      if (error) throw new Error(error.message);
    }
  },
  embed,
  model: MODEL,
  idKey: "product_type_id",
  textOf: typePrompt,
  log: (line) => console.log(line)
});
console.log(`done: ${out.saved} product types embedded, ${out.failed} skipped`);
