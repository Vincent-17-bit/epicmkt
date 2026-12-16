import { test } from "node:test";
import assert from "node:assert/strict";
import { createTextEmbedder } from "./text-embed-node.mjs";

test("createTextEmbedder loads the requested model and returns a unit vector", async () => {
  const calls = [];
  const deps = {
    CLIPTextModelWithProjection: {
      from_pretrained: async (id, o) => (calls.push(["model", id, o.dtype]), async () => ({ text_embeds: { data: [3, 4] } }))
    },
    AutoTokenizer: {
      from_pretrained: async (id) => (calls.push(["tokenizer", id]), (text, o) => (calls.push(["tokenize", text, o.truncation, o.padding, o.max_length]), { ids: 1 }))
    }
  };
  const embed = await createTextEmbedder({ modelId: "org/m", dtype: "q8", deps });
  const v = await embed("hello");
  assert.deepEqual(calls, [["model", "org/m", "q8"], ["tokenizer", "org/m"], ["tokenize", "hello", true, "max_length", 77]]);
  assert.ok(Math.abs(v[0] - 0.6) < 1e-9 && Math.abs(v[1] - 0.8) < 1e-9);
});
