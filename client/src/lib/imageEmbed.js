import { dominantColors } from "@epicmkt/shared/imageColor";
import { IMAGE_EMBEDDING_DIM, IMAGE_MODEL_DTYPE, IMAGE_MODEL_ID } from "@epicmkt/shared/imageSearchModel";

export const MODEL_ID = IMAGE_MODEL_ID;
export const MODEL_DTYPE = IMAGE_MODEL_DTYPE;
export const DIM = IMAGE_EMBEDDING_DIM;
export const SIDE = 224;
export const MAX_SIDE = 512;
export const MAX_BYTES = 15 * 1024 * 1024;

const TYPES = /^image\/(jpeg|png|webp|gif|bmp|avif)$/;
const EXTENSIONS = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;
const HEIC = /(image\/hei[cf]|\.hei[cf]$)/i;

export class ImageError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function checkFile(file) {
  if (!file) throw new ImageError("empty", "Choose a photo to search with.");
  if (HEIC.test(`${file.type} ${file.name ?? ""}`)) {
    throw new ImageError("heic", "This photo format is not supported. Take a screenshot of it or save it as a JPG, then try again.");
  }
  if (!TYPES.test(file.type) && !EXTENSIONS.test(file.name ?? "")) throw new ImageError("type", "Use a JPG, PNG or WebP photo.");
  if (file.size > MAX_BYTES) throw new ImageError("size", "That photo is too large. Use one under 15 MB.");
  if (file.size === 0) throw new ImageError("empty", "That file is empty.");
  return file;
}

export function squareLayout(width, height, side = SIDE) {
  const scale = side / Math.max(width, height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  return { dx: Math.floor((side - w) / 2), dy: Math.floor((side - h) / 2), dw: w, dh: h };
}

export function cropBox(width, height, crop) {
  if (!crop) return { sx: 0, sy: 0, sw: width, sh: height };
  const x = Math.min(Math.max(crop.x, 0), 1);
  const y = Math.min(Math.max(crop.y, 0), 1);
  const w = Math.min(Math.max(crop.w, 0.02), 1 - x);
  const h = Math.min(Math.max(crop.h, 0.02), 1 - y);
  return { sx: Math.round(x * width), sy: Math.round(y * height), sw: Math.max(1, Math.round(w * width)), sh: Math.max(1, Math.round(h * height)) };
}

export function normalize(values) {
  let sum = 0;
  for (const v of values) sum += v * v;
  const norm = Math.sqrt(sum);
  if (!norm || !Number.isFinite(norm)) throw new ImageError("embed", "Could not read this photo.");
  return Array.from(values, (v) => v / norm);
}

async function decode(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* fall through to the image element */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new ImageError("decode", "This photo could not be opened. Try another one.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawBox(source, width, height, crop) {
  const { sx, sy, sw, sh } = cropBox(width, height, crop);
  const { dx, dy, dw, dh } = squareLayout(sw, sh);
  const canvas = document.createElement("canvas");
  canvas.width = SIDE;
  canvas.height = SIDE;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, SIDE, SIDE);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh);
  return canvas;
}

export function fitSize(width, height, max = MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { w: Math.max(1, Math.round(width * scale)), h: Math.max(1, Math.round(height * scale)) };
}

function shrink(source, width, height) {
  const { w, h } = fitSize(width, height);
  if (w === width && h === height) return { source, width, height };
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height, 0, 0, w, h);
  source.close?.();
  return { source: canvas, width: w, height: h };
}

async function open(file) {
  const source = await decode(file);
  const width = source.naturalWidth || source.width;
  const height = source.naturalHeight || source.height;
  if (!width || !height) throw new ImageError("decode", "This photo could not be opened. Try another one.");
  return shrink(source, width, height);
}

export async function prepareCanvas(file, crop = null) {
  const { source, width, height } = await open(file);
  const canvas = drawBox(source, width, height, crop);
  source.close?.();
  return canvas;
}

export const CENTRE = { x: 0.15, y: 0.15, w: 0.7, h: 0.7 };
export const GRID = [
  { x: 0, y: 0, w: 0.55, h: 0.55 },
  { x: 0.45, y: 0, w: 0.55, h: 0.55 },
  { x: 0, y: 0.45, w: 0.55, h: 0.55 },
  { x: 0.45, y: 0.45, w: 0.55, h: 0.55 }
];

export async function prepareViews(file, crop = null) {
  const { source, width, height } = await open(file);
  const boxes = crop ? [crop] : [null, CENTRE, ...GRID];
  const views = boxes.map((box) => drawBox(source, width, height, box));
  source.close?.();
  return views;
}

let loading = null;

export function loadModel(onProgress) {
  if (loading) return loading;
  loading = (async () => {
    const lib = await import("@huggingface/transformers");
    lib.env.allowLocalModels = false;
    lib.env.useBrowserCache = true;
    const progress_callback = (info) => {
      if (info?.status === "progress" && Number.isFinite(info.progress)) onProgress?.(info.progress);
    };
    const open = (device) =>
      Promise.all([
        lib.CLIPVisionModelWithProjection.from_pretrained(MODEL_ID, { dtype: MODEL_DTYPE, device, progress_callback }),
        lib.AutoProcessor.from_pretrained(MODEL_ID)
      ]);
    let parts;
    try {
      parts = await open(typeof navigator !== "undefined" && navigator.gpu ? "webgpu" : "wasm");
    } catch {
      parts = await open("wasm");
    }
    return { lib, model: parts[0], processor: parts[1] };
  })();
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

export function preloadModel() {
  if (typeof navigator !== "undefined" && navigator.connection?.saveData) return;
  loadModel().catch(() => {});
}

export async function embedWithModel(canvas, onProgress) {
  const { lib, model, processor } = await loadModel(onProgress);
  const image = lib.RawImage.fromCanvas(canvas);
  const inputs = await processor(image);
  const { image_embeds } = await model(inputs);
  return normalize(image_embeds.data);
}

export function flipCanvas(canvas) {
  const flipped = document.createElement("canvas");
  flipped.width = canvas.width;
  flipped.height = canvas.height;
  const ctx = flipped.getContext("2d");
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(canvas, 0, 0);
  return flipped;
}

export function averageVectors(vectors) {
  const sum = new Array(vectors[0].length).fill(0);
  for (const vector of vectors) for (let i = 0; i < sum.length; i += 1) sum[i] += vector[i];
  return normalize(sum);
}

export async function embedImage(file, { crop = null, onProgress, embedder = embedWithModel, prepare = prepareCanvas, flip = flipCanvas } = {}) {
  checkFile(file);
  const canvas = await prepare(file, crop);
  const vectors = [await embedder(canvas, onProgress), await embedder(flip(canvas), onProgress)];
  if (vectors.some((v) => !Array.isArray(v) || v.length !== DIM)) throw new ImageError("embed", "Could not read this photo.");
  return averageVectors(vectors);
}

const checked = (vectors) => {
  if (vectors.some((v) => !Array.isArray(v) || v.length !== DIM)) throw new ImageError("embed", "Could not read this photo.");
  return vectors;
};

export function toRgb(canvas) {
  const { data } = canvas.getContext("2d").getImageData(0, 0, SIDE, SIDE);
  const rgb = new Uint8Array(SIDE * SIDE * 3);
  for (let i = 0, j = 0; i < data.length; i += 4) {
    rgb[j++] = data[i];
    rgb[j++] = data[i + 1];
    rgb[j++] = data[i + 2];
  }
  return rgb;
}

export async function packViews(canvases, quality = 0.95) {
  if (canvases.some((canvas) => typeof canvas.toBlob !== "function")) return null;
  const blobs = await Promise.all(canvases.map((canvas) => new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality))));
  if (blobs.some((blob) => !blob || !blob.size)) return null;
  const parts = await Promise.all(blobs.map((blob) => blob.arrayBuffer()));
  const out = new Uint8Array(1 + 4 * parts.length + parts.reduce((sum, part) => sum + part.byteLength, 0));
  const view = new DataView(out.buffer);
  out[0] = parts.length;
  let at = 1 + 4 * parts.length;
  parts.forEach((part, i) => {
    view.setUint32(1 + 4 * i, part.byteLength);
    out.set(new Uint8Array(part), at);
    at += part.byteLength;
  });
  return out;
}

const found = new WeakMap();

export const foundFor = (vector) => found.get(vector) ?? null;

export async function embedOnServer(canvases, { fetcher = fetch, find = null, colors = [], extra = null } = {}) {
  const sent = find === "refine" && extra ? [extra, ...canvases] : canvases;
  const packed = await packViews(sent).catch(() => null);
  let body = packed;
  if (!body) {
    const view = SIDE * SIDE * 3;
    body = new Uint8Array(sent.length * view);
    sent.forEach((canvas, i) => body.set(toRgb(canvas), i * view));
  }
  const type = packed ? "application/x-epic-views" : "application/octet-stream";
  const query = find ? `?find=${find}${colors.length ? `&colors=${colors.join(",")}` : ""}` : "";
  const res = await fetcher(`/api/image-embed${query}`, { method: "POST", headers: { "Content-Type": type }, body, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`image_embed_${res.status}`);
  const { embeddings, results } = await res.json();
  if (!Array.isArray(embeddings) || embeddings.length !== sent.length) throw new Error("image_embed_shape");
  const out = sent === canvases ? embeddings : embeddings.slice(1);
  if (Array.isArray(results)) {
    found.set(out, results);
    if (find === "first") found.set(out[0], results);
  }
  return out;
}

export async function embedBatch(canvases, onProgress, { server = embedOnServer, local = embedWithModel, find = null, colors = [], extra = null } = {}) {
  try {
    return await server(canvases, { find, colors, extra });
  } catch {
    const out = [];
    for (const canvas of canvases) out.push(await local(canvas, onProgress));
    return out;
  }
}

export async function embedImageStaged(file, { crop = null, onProgress, embedder = embedWithModel, batch = null, prepare = prepareViews, flip = flipCanvas } = {}) {
  checkFile(file);
  const run = async (views, meta = {}) => {
    if (batch) return batch(views, onProgress, meta);
    const out = [];
    for (const view of views) out.push(await embedder(view, onProgress));
    return out;
  };
  const [full, centre, ...grid] = await prepare(file, crop);
  let colors = [];
  try {
    colors = dominantColors(toRgb(full), { step: 2 });
  } catch {
    colors = [];
  }
  const [embedding] = checked(await run([full], { find: "first", colors }));
  const refine = async () => {
    const views = [flip(full), ...(centre ? [centre, flip(centre)] : []), ...grid];
    const vectors = checked(await run(views, centre ? { find: "refine", colors, extra: full } : {}));
    const [mirror, ...rest] = vectors;
    const crops = [];
    if (centre) crops.push(averageVectors([rest.shift(), rest.shift()]));
    crops.push(...rest);
    const refined = averageVectors([embedding, mirror]);
    const prefetched = foundFor(vectors);
    if (prefetched) found.set(refined, prefetched);
    return { embedding: refined, crops };
  };
  return { embedding, colors, refine };
}

export async function embedImageMulti(file, options = {}) {
  const { refine } = await embedImageStaged(file, options);
  return refine();
}
