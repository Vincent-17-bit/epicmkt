import { test } from "node:test";
import assert from "node:assert/strict";
import { SIDE, createEmbedder, l2 } from "./image-embed-node.mjs";

test("l2 returns a unit vector and rejects zero vectors", () => {
  const v = l2([3, 4]);
  assert.ok(Math.abs(v[0] - 0.6) < 1e-9 && Math.abs(v[1] - 0.8) < 1e-9);
  assert.throws(() => l2([0, 0]));
});

function fakeDeps(embeds) {
  const calls = [];
  const chain = {
    rotate: () => (calls.push("rotate"), chain),
    flatten: (o) => (calls.push(["flatten", o.background]), chain),
    resize: (w, h, o) => (calls.push(["resize", w, h, o.fit, o.background]), chain),
    removeAlpha: () => (calls.push("removeAlpha"), chain),
    raw: () => chain,
    toBuffer: async () => ({ data: Buffer.alloc(SIDE * SIDE * 3), info: { width: SIDE, height: SIDE } })
  };
  class RawImage {
    constructor(data, width, height, channels) {
      Object.assign(this, { data, width, height, channels });
    }
  }
  const lib = {
    RawImage,
    CLIPVisionModelWithProjection: {
      from_pretrained: async (id, opts) => {
        calls.push(["model", id, opts.dtype]);
        return async () => ({ image_embeds: { data: embeds } });
      }
    },
    AutoProcessor: {
      from_pretrained: async (id) => {
        calls.push(["processor", id]);
        return async (image) => ({ image });
      }
    }
  };
  return { deps: { sharp: () => chain, lib }, calls };
}

test("createEmbedder loads the requested model and preprocesses like the browser", async () => {
  const { deps, calls } = fakeDeps([3, 4]);
  const embed = await createEmbedder({ modelId: "org/model", dtype: "q8", deps });
  const vector = await embed(Buffer.from("img"));
  assert.deepEqual(calls.slice(0, 2), [["model", "org/model", "q8"], ["processor", "org/model"]]);
  assert.ok(calls.some((c) => Array.isArray(c) && c[0] === "resize" && c[1] === 224 && c[2] === 224 && c[3] === "contain" && c[4] === "#ffffff"));
  assert.ok(calls.some((c) => Array.isArray(c) && c[0] === "flatten" && c[1] === "#ffffff"));
  assert.ok(calls.includes("rotate"));
  assert.ok(Math.abs(Math.hypot(...vector) - 1) < 1e-9);
});
