import { parseModelKey } from "../../shared/src/imageSearchModel.js";
import { leaveOneOut, normalize, summarize } from "./image-eval.mjs";

const SUFFIX = { fp32: "", fp16: "_fp16", q8: "_quantized", int8: "_int8", uint8: "_uint8", q4: "_q4", q4f16: "_q4f16", bnb4: "_bnb4" };

export function visionFile(dtype) {
  return dtype in SUFFIX ? `onnx/vision_model${SUFFIX[dtype]}.onnx` : null;
}

export async function modelDownloadBytes(key, fetchJson) {
  const parsed = parseModelKey(key);
  const file = parsed && visionFile(parsed.dtype);
  if (!file) return null;
  const files = await fetchJson(`https://huggingface.co/api/models/${parsed.id}/tree/main/onnx`);
  const hit = Array.isArray(files) ? files.find((f) => f.path === file) : null;
  const size = hit?.lfs?.size ?? hit?.size;
  return Number.isFinite(size) ? size : null;
}

export async function embedPhotos({ photos, download, embed, now = () => performance.now() }) {
  const rows = [];
  let failed = 0;
  let spent = 0;
  for (const photo of photos) {
    try {
      const buffer = await download(photo.url);
      const started = now();
      const vector = await embed(buffer);
      spent += now() - started;
      rows.push({ itemId: photo.itemId, path: photo.path, vec: normalize(vector) });
    } catch {
      failed += 1;
    }
  }
  return { rows, failed, msPerPhoto: rows.length ? spent / rows.length : 0 };
}

export async function compareModels({ photos, models, download, names, categories, now }) {
  const cache = new Map();
  const cachedDownload = async (url) => {
    if (!cache.has(url)) cache.set(url, download(url));
    return cache.get(url);
  };
  const out = [];
  for (const model of models) {
    const embedded = await embedPhotos({ photos, download: cachedDownload, embed: model.embed, now });
    const held = leaveOneOut(embedded.rows);
    const summary = summarize(held.results, { names, categories, skipped: held.skipped });
    out.push({ key: model.key, downloadBytes: model.downloadBytes ?? null, msPerPhoto: embedded.msPerPhoto, failed: embedded.failed, photos: embedded.rows.length, summary });
  }
  return out;
}

const pct = (n) => `${(n * 100).toFixed(1)}%`;
const pad = (text, width) => (text.length >= width ? text.slice(0, width) : text + " ".repeat(width - text.length));

export function formatComparison(results) {
  const lines = ["model comparison (same photos, leave-one-out)", `${pad("model", 44)} ${pad("top-1", 7)} ${pad("top-5", 7)} ${pad("download", 10)} ms/photo`];
  for (const r of results) {
    const mb = r.downloadBytes === null ? "unknown" : `${(r.downloadBytes / 1048576).toFixed(0)} MB`;
    lines.push(`${pad(r.key, 44)} ${pad(pct(r.summary.top1), 7)} ${pad(pct(r.summary.top5), 7)} ${pad(mb, 10)} ${r.msPerPhoto.toFixed(0)}`);
  }
  return lines.join("\n");
}

export function verdict(results, { minGain = 0.03, maxMb = 120 } = {}) {
  const [base, ...rest] = results;
  const best = rest
    .filter((r) => r.summary.top1 - base.summary.top1 >= minGain && r.downloadBytes !== null && r.downloadBytes / 1048576 <= maxMb)
    .sort((a, b) => b.summary.top1 - a.summary.top1)[0];
  return best ? { adopt: true, key: best.key } : { adopt: false, key: base.key };
}
