export const IMAGE_MODEL_ID = "Xenova/clip-vit-base-patch32";
export const IMAGE_MODEL_DTYPE = "q8";
export const IMAGE_EMBEDDING_DIM = 512;

export const modelKey = (id = IMAGE_MODEL_ID, dtype = IMAGE_MODEL_DTYPE) => `${id}:${dtype}`;

export function parseModelKey(key) {
  const text = typeof key === "string" ? key.trim() : "";
  const cut = text.lastIndexOf(":");
  const id = cut === -1 ? text : text.slice(0, cut);
  const dtype = cut === -1 ? IMAGE_MODEL_DTYPE : text.slice(cut + 1);
  if (!/^[\w-][\w.-]*\/[\w-][\w.-]*$/.test(id) || !/^(fp32|fp16|q8|int8|uint8|q4|q4f16|bnb4)$/.test(dtype)) return null;
  return { id, dtype };
}

export const IMAGE_MODEL = modelKey();
