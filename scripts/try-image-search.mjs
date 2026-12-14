import { readdir } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { MODEL } from "./lib/image-index.mjs";
import { createEmbedder } from "./lib/image-embed-node.mjs";
import { tryPhoto } from "./lib/image-try.mjs";

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const target = arg("photo");
const site = arg("site");
if (!target || !site) {
  console.error("Usage: node --env-file=scripts/.env scripts/try-image-search.mjs --site=https://your-site --photo=<file or folder>");
  process.exit(1);
}
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (scripts/.env).");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });
const [modelId, dtype] = MODEL.split(":");
const embed = await createEmbedder({ modelId, dtype });

const IMAGE = /\.(jpe?g|png|webp)$/i;
const listing = await readdir(target, { withFileTypes: true }).catch(() => null);
const files = listing ? listing.filter((e) => e.isFile() && IMAGE.test(e.name)).map((e) => path.join(target, e.name)) : [target];

const names = async (ids) => {
  if (!ids.length) return new Map();
  const { data, error } = await db.from("items").select("id,name").in("id", ids);
  if (error) throw new Error(error.message);
  return new Map(data.map((r) => [r.id, r.name]));
};

for (const file of files) {
  try {
    const out = await tryPhoto({ file, embed, site, names });
    console.log(`\n${path.basename(file)}   embed ${out.embedMs.toFixed(0)} ms   live search ${out.ms.toFixed(0)} ms`);
    console.log(out.text);
  } catch (error) {
    console.log(`\n${path.basename(file)}   failed: ${error.message}`);
  }
}
