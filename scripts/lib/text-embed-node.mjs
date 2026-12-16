import { l2 } from "./image-embed-node.mjs";

export async function createTextEmbedder({ modelId, dtype, deps } = {}) {
  const lib = deps ?? (await import("@huggingface/transformers"));
  const model = await lib.CLIPTextModelWithProjection.from_pretrained(modelId, { dtype });
  const tokenizer = await lib.AutoTokenizer.from_pretrained(modelId);
  return async (text) => {
    const inputs = tokenizer(text, { padding: "max_length", max_length: 77, truncation: true });
    const { text_embeds } = await model(inputs);
    return l2(text_embeds.data);
  };
}
