import { EMBEDDING_DIM, MODEL_DTYPE, MODEL_ID } from "./model.js";

export { EMBEDDING_DIM, MODEL_DTYPE, MODEL_ID };

export const SIDE = 224;
export const VIEW_BYTES = SIDE * SIDE * 3;
export const MAX_VIEWS = 8;

export function splitViews(bytes) {
  if (!bytes || !bytes.length || bytes.length % VIEW_BYTES !== 0) return null;
  const count = bytes.length / VIEW_BYTES;
  if (count > MAX_VIEWS) return null;
  return Array.from({ length: count }, (_, i) => bytes.subarray(i * VIEW_BYTES, (i + 1) * VIEW_BYTES));
}

export function l2(values) {
  const list = Array.from(values);
  const norm = Math.sqrt(list.reduce((s, v) => s + v * v, 0));
  if (!norm || !Number.isFinite(norm) || list.length !== EMBEDDING_DIM) throw new Error("bad_vector");
  return list.map((v) => v / norm);
}

export function average(vectors) {
  const sum = new Array(EMBEDDING_DIM).fill(0);
  for (const vector of vectors) for (let i = 0; i < EMBEDDING_DIM; i += 1) sum[i] += vector[i];
  return l2(sum);
}

export function queryFrom(embeddings, mode) {
  if (mode === "first" && embeddings.length === 1) return { embedding: embeddings[0], crops: [] };
  if (mode === "refine" && embeddings.length === 8) return { embedding: average(embeddings.slice(0, 2)), crops: [average(embeddings.slice(2, 4)), ...embeddings.slice(4)] };
  return null;
}

let loading = null;

export function loadServerModel({ importer = () => import("@huggingface/transformers"), root } = {}) {
  if (loading) return loading;
  loading = (async () => {
    const lib = await importer();
    lib.env.allowRemoteModels = false;
    lib.env.allowLocalModels = true;
    lib.env.localModelPath = root;
    const [model, processor] = await Promise.all([
      lib.CLIPVisionModelWithProjection.from_pretrained(MODEL_ID, { dtype: MODEL_DTYPE }),
      lib.AutoProcessor.from_pretrained(MODEL_ID)
    ]);
    return { lib, model, processor };
  })();
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

export async function embedViews(views, ready) {
  const { lib, model, processor } = await ready;
  const out = [];
  for (const view of views) {
    const image = new lib.RawImage(new Uint8ClampedArray(view), SIDE, SIDE, 3);
    const { image_embeds } = await model(await processor(image));
    out.push(l2(image_embeds.data));
  }
  return out;
}

export async function readBody(req, limit = VIEW_BYTES * MAX_VIEWS) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export const PACKED_TYPE = "application/x-epic-views";
export const MAX_PACKED = 1_600_000;

export function unpackViews(bytes) {
  if (!bytes || bytes.length < 5) return null;
  const count = bytes[0];
  if (count < 1 || count > MAX_VIEWS || bytes.length < 1 + 4 * count) return null;
  const parts = [];
  let at = 1 + 4 * count;
  for (let i = 0; i < count; i += 1) {
    const size = bytes.readUInt32BE(1 + 4 * i);
    if (!size || at + size > bytes.length) return null;
    parts.push(bytes.subarray(at, at + size));
    at += size;
  }
  return at === bytes.length ? parts : null;
}

export async function decodeViews(parts, { loadSharp = async () => (await import("sharp")).default } = {}) {
  const sharp = await loadSharp();
  return Promise.all(
    parts.map(async (part) => {
      const { data } = await sharp(part).flatten({ background: "#ffffff" }).removeAlpha().resize(SIDE, SIDE, { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
      return new Uint8Array(data);
    })
  );
}
