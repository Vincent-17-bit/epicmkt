import { test } from "node:test";
import assert from "node:assert/strict";
import { DIM } from "./image-index.mjs";
import { buildProductText, indexText } from "./text-index.mjs";

const vec = () => new Array(DIM).fill(0.1);

test("buildProductText joins name, brand, category and variants without duplicates", () => {
  assert.equal(
    buildProductText({ name: "  Yeti  Rambler ", brand: "Yeti", category: "Home", variants: ["Black", "black", "Navy"] }),
    "Yeti Rambler, Yeti, Home, Black, Navy"
  );
});

test("buildProductText tolerates missing fields and caps the length", () => {
  assert.equal(buildProductText({}), "");
  assert.equal(buildProductText({ name: "a", brand: null, variants: null }), "a");
  assert.equal(buildProductText({ name: "x".repeat(500) }).length, 300);
});

function fakeDb(batches) {
  const saved = [];
  const queue = [...batches];
  return { saved, listMissing: async () => queue.shift() ?? [], save: async (rows) => saved.push(...rows) };
}

test("indexText embeds each product's text and saves with its hash", async () => {
  const db = fakeDb([[{ item_id: "a", name: "Cola", brand: "Coke", category: "Drinks", variants: [], source_hash: "h1" }]]);
  const texts = [];
  const out = await indexText({ db, embed: async (t) => (texts.push(t), vec()), model: "m" });
  assert.deepEqual(texts, ["Cola, Coke, Drinks"]);
  assert.equal(out.saved, 1);
  assert.equal(db.saved[0].item_id, "a");
  assert.equal(db.saved[0].model, "m");
  assert.equal(db.saved[0].source_hash, "h1");
  assert.match(db.saved[0].embedding, /^\[0\.1,/);
});

test("indexText skips empty text and bad vectors without stopping", async () => {
  const db = fakeDb([[
    { item_id: "a", name: "", source_hash: "1" },
    { item_id: "b", name: "Bad", source_hash: "2" },
    { item_id: "c", name: "Good", source_hash: "3" }
  ]]);
  const out = await indexText({ db, embed: async (t) => (t === "Bad" ? [1, 2] : vec()) });
  assert.equal(out.saved, 1);
  assert.equal(out.failed, 2);
  assert.deepEqual(db.saved.map((r) => r.item_id), ["c"]);
});

test("indexText never retries the same row in one run", async () => {
  const row = { item_id: "a", name: "X", source_hash: "h" };
  const db = fakeDb([[row], [row]]);
  let calls = 0;
  await indexText({ db, embed: async () => (calls += 1, vec()) });
  assert.equal(calls, 1);
});
