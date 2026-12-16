import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createDb } from "./lib/supabase-db.mjs";
import { imageUrl } from "../shared/src/seller/images.js";
import { MODEL } from "./lib/image-index.mjs";
import { createEmbedder, l2 } from "./lib/image-embed-node.mjs";
import { compareModels, modelDownloadBytes } from "./lib/image-compare.mjs";
import { parseModelKey } from "../shared/src/imageSearchModel.js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (scripts/.env).");
  process.exit(1);
}
const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const list = (name, fallback) => arg(name, fallback).split(",").map((v) => v.trim()).filter(Boolean);
const ids = list("models", "Xenova/mobileclip_s0,Xenova/mobileclip_s2");
const dtypes = list("dtypes", "fp32,fp16,q8,int8,uint8");
const sides = list("sides", "224").map(Number);
const maxPhotos = Number(arg("max-photos", 400)) || 400;
const maxMb = Number(arg("max-mb", 120));
const probe = process.argv.includes("--probe");
const text = process.argv.includes("--text");
const noBase = process.argv.includes("--no-baseline");
const cloudName = process.env.VITE_CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUD_NAME || "";
const db = createDb(url, key);
const fetchJson = async (u) => (await fetch(u, { signal: AbortSignal.timeout(20000) })).json();
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const download = async (u) => {
  let last;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      const res = await fetch(u, { signal: AbortSignal.timeout(45000) });
      if (!res.ok) throw new Error(`http ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      last = err;
      await pause(attempt * 1500);
    }
  }
  throw last;
};

const { data, error } = await db.from("item_image_embeddings").select("item_id,image_path").order("item_id").order("image_path").limit(maxPhotos);
if (error) throw new Error(error.message);
const photos = data.map((r) => ({ itemId: r.item_id, path: r.image_path, url: imageUrl(r.image_path, { cloudName, supabaseUrl: url, width: 512 }) })).filter((p) => p.url && !p.path.includes("#aug:"));
console.log(`${photos.length} real photos, ${data.length - photos.length} augmented copies skipped`);
const fetched = new Map();
const reasons = new Map();
let cursor = 0;
await Promise.all(
  Array.from({ length: 2 }, async () => {
    while (cursor < photos.length) {
      const photo = photos[cursor++];
      try {
        fetched.set(photo.url, await download(photo.url));
      } catch (err) {
        reasons.set(err.message, [...(reasons.get(err.message) ?? []), photo.path]);
      }
    }
  })
);
const missing = photos.length - fetched.size;
console.log(`${fetched.size} downloaded, ${missing} failed`);
if (missing) {
  for (const [reason, paths] of reasons) console.error(`${paths.length} x ${reason}, e.g. ${paths[0]}`);
  console.error("Some photos could not be downloaded. Check the connection and run again; scores would not cover the same photos.");
  process.exit(1);
}
const cached = async (u) => fetched.get(u);
const sample = fetched.get(photos[0].url);

async function sideEmbedder({ modelId, dtype, side }) {
  const [{ default: sharp }, lib] = await Promise.all([import("sharp"), import("@huggingface/transformers")]);
  const model = await lib.CLIPVisionModelWithProjection.from_pretrained(modelId, { dtype });
  const processor = await lib.AutoProcessor.from_pretrained(modelId);
  const prepare = async (buffer) => {
    const { data: raw, info } = await sharp(buffer)
      .rotate()
      .flatten({ background: "#ffffff" })
      .resize(side, side, { fit: "contain", background: "#ffffff" })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return new lib.RawImage(new Uint8ClampedArray(raw), info.width, info.height, 3);
  };
  const run = async (buffer) => {
    const inputs = await processor(await prepare(buffer));
    return { inputs, out: await model(inputs) };
  };
  return { processor, run, embed: async (buffer) => l2((await run(buffer)).out.image_embeds.data) };
}

async function textCheck(modelId, dtype) {
  const lib = await import("@huggingface/transformers");
  const model = await lib.CLIPTextModelWithProjection.from_pretrained(modelId, { dtype });
  const tokenizer = await lib.AutoTokenizer.from_pretrained(modelId);
  const { text_embeds } = await model(tokenizer(["a red dress", "a leather shoe"], { padding: "max_length", max_length: 77, truncation: true }));
  const [a, b] = [0, 1].map((i) => Array.from(text_embeds.data.slice(i * text_embeds.dims[1], (i + 1) * text_embeds.dims[1])));
  return `${text_embeds.dims.join("x")} finite=${a.concat(b).every(Number.isFinite)}`;
}

const entries = [];
if (!noBase) {
  const base = parseModelKey(MODEL);
  entries.push({ id: base.id, dtype: base.dtype, side: 224, embed: await createEmbedder({ modelId: base.id, dtype: base.dtype }) });
}
for (const id of ids) {
  for (const dtype of dtypes) {
    for (const side of sides) {
      try {
        const e = await sideEmbedder({ modelId: id, dtype, side });
        if (probe) {
          const { inputs, out } = await e.run(sample);
          const cfg = e.processor.image_processor ?? {};
          console.log(`probe ${id}:${dtype}@${side}`);
          console.log(`  pixel_values ${inputs.pixel_values.dims.join("x")}`);
          console.log(`  outputs ${Object.entries(out).map(([k, t]) => `${k}[${t.dims.join("x")}]`).join(" ")}`);
          console.log(`  processor ${JSON.stringify({ size: cfg.size, crop: cfg.crop_size, normalize: cfg.do_normalize, mean: cfg.image_mean, std: cfg.image_std, rescale: cfg.do_rescale, factor: cfg.rescale_factor })}`);
        }
        if (text) {
          try {
            console.log(`text ${id}:${dtype} -> ${await textCheck(id, dtype)}`);
          } catch (err) {
            console.log(`text ${id}:${dtype} failed: ${err.message}`);
          }
        }
        entries.push({ id, dtype, side, embed: e.embed });
      } catch (err) {
        console.warn(`skip ${id}:${dtype}@${side}: ${err.message}`);
      }
    }
  }
}

for (const e of entries) {
  e.key = `${e.id}:${e.dtype}@${e.side}`;
  e.downloadBytes = await modelDownloadBytes(`${e.id}:${e.dtype}`, fetchJson).catch(() => null);
}
if (entries.length < 1) {
  console.error("No model loaded.");
  process.exit(1);
}

const timings = new Map();
for (const e of entries) {
  for (let i = 0; i < 5; i += 1) await e.embed(sample).catch(() => null);
  const raw = e.embed;
  const times = [];
  timings.set(e.key, times);
  e.embed = async (buffer) => {
    const started = performance.now();
    const out = await raw(buffer);
    times.push(performance.now() - started);
    return out;
  };
}
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const results = await compareModels({ photos, models: entries, download: cached });
const byKey = new Map(entries.map((e) => [e.key, e]));
const pct = (n) => `${(n * 100).toFixed(1)}%`;
const medianOf = (r) => median(timings.get(r.key));
const baseMs = noBase ? null : medianOf(results[0]);
const rows = results.map((r, i) => {
  const e = byKey.get(r.key);
  const mb = r.downloadBytes === null ? null : r.downloadBytes / 1048576;
  const gate = noBase || i === 0 ? "" : r.summary.top1 >= 0.9 && r.summary.top5 >= 0.99 && medianOf(r) <= baseMs && mb !== null && mb <= maxMb ? "PASS" : "fail";
  return { model: e.id.split("/")[1], dtype: e.dtype, side: e.side, mb: mb === null ? "?" : mb.toFixed(0), top1: pct(r.summary.top1), top5: pct(r.summary.top5), median_ms: medianOf(r).toFixed(0), mean_ms: r.msPerPhoto.toFixed(0), n: `${r.photos}/${r.failed}`, gate };
});
console.table(rows);

const outDir = arg("out", "scripts/.eval-output");
await mkdir(outDir, { recursive: true });
const file = path.join(outDir, `diagnose-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
await writeFile(file, JSON.stringify({ createdAt: new Date().toISOString(), rows, results }, null, 2));
console.log(`wrote ${file}`);
