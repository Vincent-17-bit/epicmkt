import { IMAGE_EMBEDDING_DIM, IMAGE_MODEL_DTYPE, IMAGE_MODEL_ID } from "@epicmkt/shared/imageSearchModel";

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
  if (!norm || !Number.isFinite(norm) || list.length !== IMAGE_EMBEDDING_DIM) throw new Error("bad_vector");
  return list.map((v) => v / norm);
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
      lib.CLIPVisionModelWithProjection.from_pretrained(IMAGE_MODEL_ID, { dtype: IMAGE_MODEL_DTYPE }),
      lib.AutoProcessor.from_pretrained(IMAGE_MODEL_ID)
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
