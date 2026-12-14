import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { imageUrl } from "../shared/src/seller/images.js";
import { MODEL } from "./lib/image-index.mjs";
import { parseAugPath } from "./lib/image-augment.mjs";
import { formatLatency, latencyReport } from "./lib/image-latency.mjs";
import { createEmbedder } from "./lib/image-embed-node.mjs";
import { augmentVerdict, formatStress, pickSample, stressEval } from "./lib/image-stress.mjs";
import { formatJunk, junkScores, readJunk, bestMarginTable, formatBestMargin, formatVariantMargin, variantMarginTable, formatTypeBoost, tuneTypeBoost, calibrate, evaluateExtra, formatCalibration, formatReport, formatWeights, leaveOneOut, leaveProductOut, parseVector, readLabelled, summarize, tuneTextWeight } from "./lib/image-eval.mjs";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (scripts/.env).");
  process.exit(1);
}
const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const model = arg("model", MODEL);
const extraDir = arg("extra", "");
const outDir = arg("out", "scripts/.eval-output");
const rows = Number(arg("rows", 15)) || 15;
const junkDir = arg("junk", "");
const stressLimit = process.argv.includes("--stress") ? 60 : Number(arg("stress", 0)) || 0;
const cloudName = process.env.VITE_CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUD_NAME || "";
let embedder = null;
const getEmbed = async () => {
  if (!embedder) {
    const [modelId, dtype] = model.split(":");
    embedder = await createEmbedder({ modelId, dtype });
  }
  return embedder;
};
const db = createClient(url, key, { auth: { persistSession: false } });

async function pages(table, columns, order, filter) {
  const all = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from(table).select(columns);
    if (filter) q = filter(q);
    for (const col of order) q = q.order(col);
    q = q.range(from, from + 999);
    const { data, error } = await q;
    if (error) throw new Error(`${table}: ${error.message}`);
    all.push(...data);
    if (data.length < 1000) return all;
  }
}

const embeddingRows = await pages("item_image_embeddings", "item_id,image_path,embedding,variant_id", ["item_id", "image_path"], (q) => q.eq("model", model));
if (!embeddingRows.length) {
  console.error(`No embeddings for model ${model}. Run the indexer first.`);
  process.exit(1);
}
const parsed = embeddingRows.map((r) => ({ itemId: r.item_id, path: r.image_path, vec: parseVector(r.embedding), variantId: r.variant_id ?? null, ...parseAugPath(r.image_path) }));
const realIndex = parsed.filter((r) => !r.aug);
const augIndex = parsed.filter((r) => r.aug);
const index = [...realIndex, ...augIndex];

const textRows = await pages("item_text_embeddings", "item_id,embedding", ["item_id"], (q) => q.eq("model", model));
const textVectors = new Map(textRows.map((r) => [r.item_id, parseVector(r.embedding)]));
const weight = Number(arg("text-weight", 0)) || 0;
const typeRows = await pages("product_type_text_embeddings", "product_type_id,embedding", ["product_type_id"], (q) => q.eq("model", model));

const items = await pages("items", "id,name,business_id,product_type_id", ["id"]);
const businesses = await pages("businesses", "id,category_id", ["id"]);
const categoryOf = new Map(businesses.map((b) => [b.id, b.category_id]));
const names = new Map(items.map((i) => [i.id, i.name]));
const categories = new Map(items.map((i) => [i.id, categoryOf.get(i.business_id) ?? null]));

const types = {
  vecs: new Map(typeRows.map((r) => [r.product_type_id, parseVector(r.embedding)])),
  typeOf: new Map(items.filter((i) => i.product_type_id).map((i) => [i.id, i.product_type_id])),
};
const typeBoost = Number(arg("type-boost", 0)) || 0;

const held = leaveOneOut(index, { text: textVectors, weight, types, typeBoost });
const looSummary = summarize(held.results, { names, categories, skipped: held.skipped });
console.log(formatReport(`leave-one-out (${model})`, looSummary, { rows }));

let augmentation = null;
if (augIndex.length) {
  const without = summarize(leaveOneOut(realIndex).results);
  const withAug = looSummary;
  augmentation = { copies: augIndex.length, without: { top1: without.top1, top5: without.top5 }, with: { top1: withAug.top1, top5: withAug.top5 } };
  console.log(`\nindex augmentation: ${augIndex.length} copies. clean top-1 ${(without.top1 * 100).toFixed(1)}% -> ${(withAug.top1 * 100).toFixed(1)}%, top-5 ${(without.top5 * 100).toFixed(1)}% -> ${(withAug.top5 * 100).toFixed(1)}%`);
}

let realJunk = null;
if (junkDir) {
  realJunk = junkScores(await readJunk(junkDir, await getEmbed()), index);
  console.log(`\n${formatJunk(realJunk)}`);
}
const junk = realJunk?.length ? realJunk : new Set(index.map((r) => r.itemId)).size > 1 ? leaveProductOut(index) : [];
const calibration = junk.length ? calibrate(held.results, junk) : null;
if (calibration) console.log(`\n${formatCalibration(calibration)}${realJunk?.length ? "" : "\n(junk here is your own look-alike products: pass --junk=<folder> of photos you do not sell for a real floor)"}`);

const tuning = textVectors.size ? tuneTextWeight(index, textVectors) : null;
if (tuning) console.log(`\n${formatWeights(tuning)}`);
else console.log("\nno text embeddings yet: run index-product-text.mjs to tune the text weight");

const typeTuning = types.vecs.size && types.typeOf.size ? tuneTypeBoost(index, types) : null;
console.log(typeTuning ? `\n${formatTypeBoost(typeTuning)}` : "\nno product types embedded yet: run npm run index:product-types");

const marginTable = bestMarginTable(index, undefined, { types, typeBoost: typeTuning?.recommended ?? 0 });
console.log(`\n${formatBestMargin(marginTable)}`);

const variantMargin = variantMarginTable(index);
console.log(`\n${formatVariantMargin(variantMargin)}`);

let stress = null;
if (stressLimit) {
  const sample = pickSample(realIndex, stressLimit);
  const photos = [];
  for (const entry of sample) {
    const link = imageUrl(entry.path, { cloudName, supabaseUrl: url, width: 512 });
    const res = link ? await fetch(link, { signal: AbortSignal.timeout(20000) }).catch(() => null) : null;
    if (res?.ok) photos.push({ ...entry, buffer: Buffer.from(await res.arrayBuffer()) });
  }
  stress = await stressEval({ rows: realIndex, alt: augIndex.length ? index : null, photos, embed: await getEmbed() });
  console.log(`\n${formatStress(stress)}`);
}

let latency = null;
if (process.argv.includes("--latency")) {
  latency = await latencyReport({ embed: await getEmbed() });
  console.log(`\n${formatLatency(latency)}`);
}

let extraSummary = null;
if (extraDir) {
  const embed = await getEmbed();
  const queries = await readLabelled(extraDir, embed);
  extraSummary = summarize(evaluateExtra(queries, index), { names, categories });
  console.log(`\n${formatReport(`extra photos (${extraDir})`, extraSummary, { rows })}`);
}

if (process.argv.includes("--report")) {
  await mkdir(outDir, { recursive: true });
  const file = path.join(outDir, `image-search-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  await writeFile(file, JSON.stringify({ model, createdAt: new Date().toISOString(), indexedPhotos: index.length, leaveOneOut: looSummary, calibration, textWeight: tuning, typeBoost: typeTuning, bestMargin: marginTable, variantMargin, latency, augmentation, augmentVerdict: stress && augIndex.length ? augmentVerdict(stress) : null, stress, junk: realJunk, extra: extraSummary }, null, 2));
  console.log(`\nwrote ${file}`);
}
