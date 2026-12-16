import test from "node:test";
import assert from "node:assert/strict";
import { TAGS, colorsOfPhoto, ensureVocab, indexAttributes, tagPrompt } from "./image-attributes.mjs";

const unit = () => Array.from({ length: 512 }, (_, i) => (i === 0 ? 1 : 0));

test("prompts read naturally", () => {
  assert.equal(tagPrompt("shoe"), "a photo of a shoe");
  assert.equal(tagPrompt("armchair"), "a photo of an armchair");
  assert.equal(new Set(TAGS).size, TAGS.length);
});

test("adds only the tags the table is missing", async () => {
  const saved = [];
  const db = { listVocab: async () => ["shoe"], saveVocab: async (rows) => saved.push(...rows) };
  const added = await ensureVocab({ db, embedText: async () => unit(), model: "m", tags: ["shoe", "bag"] });
  assert.equal(added, 1);
  assert.equal(saved[0].tag, "bag");
  assert.match(saved[0].embedding, /^\[1,0,/);
});

test("rejects a bad tag vector", async () => {
  const db = { listVocab: async () => [], saveVocab: async () => {} };
  await assert.rejects(ensureVocab({ db, embedText: async () => [1, 2], model: "m", tags: ["bag"] }), /bad vector/);
});

test("saves colours for each item once and skips failures without looping", async () => {
  let pending = [{ item_id: "a", image_path: "p/a" }, { item_id: "b", image_path: "p/b" }];
  const saved = [];
  const out = await indexAttributes({
    db: {
      listMissing: async () => pending,
      save: async (id, model, colors) => {
        saved.push([id, model, colors]);
        pending = pending.filter((r) => r.item_id !== id);
      }
    },
    urlFor: (p) => `https://x/${p}`,
    download: async (u) => (u.endsWith("b") ? Promise.reject(new Error("http 404")) : Buffer.from("a")),
    colorsOf: async () => ["red"],
    model: "m"
  });
  assert.deepEqual(out, { saved: 1, failed: 1 });
  assert.deepEqual(saved, [["a", "m", ["red"]]]);
});

test("reads colours from a decoded photo", async () => {
  const data = Buffer.from(Array.from({ length: 64 * 3 }, (_, i) => [220, 20, 30][i % 3]));
  const chain = { flatten: () => chain, removeAlpha: () => chain, resize: () => chain, raw: () => chain, toBuffer: async () => ({ data }) };
  assert.deepEqual(await colorsOfPhoto(Buffer.from("x"), { sharp: () => chain }), ["red"]);
});
