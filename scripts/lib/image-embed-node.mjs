export const SIDE = 224;

export function l2(values) {
  const list = Array.from(values);
  const norm = Math.sqrt(list.reduce((s, v) => s + v * v, 0));
  if (!norm || !Number.isFinite(norm)) throw new Error("zero vector");
  return list.map((v) => v / norm);
}

async function realDeps() {
  const [{ default: sharp }, lib] = await Promise.all([import("sharp"), import("@huggingface/transformers")]);
  return { sharp, lib };
}

export async function createEmbedder({ modelId, dtype, deps } = {}) {
  const { sharp, lib } = deps ?? (await realDeps());
  const model = await lib.CLIPVisionModelWithProjection.from_pretrained(modelId, { dtype });
  const processor = await lib.AutoProcessor.from_pretrained(modelId);
  const squareRaw = async (buffer) => {
    const { data, info } = await sharp(buffer)
      .rotate()
      .flatten({ background: "#ffffff" })
      .resize(SIDE, SIDE, { fit: "contain", background: "#ffffff" })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return new lib.RawImage(new Uint8ClampedArray(data), info.width, info.height, 3);
  };
  return async (buffer) => {
    const inputs = await processor(await squareRaw(buffer));
    const { image_embeds } = await model(inputs);
    return l2(image_embeds.data);
  };
}
