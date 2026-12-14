import { test } from "node:test";
import assert from "node:assert/strict";
import { DIM, indexImages } from "./image-index.mjs";

const vec = () => new Array(DIM).fill(0.5);
const makeDb = (rows) => {
  const pending = [...rows];
  const saved = [];
  return {
    saved,
    listMissing: async (model, limit) => pending.filter((r) => !saved.some((s) => s.item_id === r.item_id && s.image_path === r.image_path)).slice(0, limit),
    save: async (batch) => saved.push(...batch)
  };
};

test("embeds every missing photo and saves vectors as pgvector literals", async () => {
  const db = makeDb([{ item_id: "a", image_path: "p1" }, { item_id: "a", image_path: "p2" }, { item_id: "b", image_path: "p3" }]);
  const out = await indexImages({ db, urlFor: (p) => `u/${p}`, download: async (u) => u, embed: async () => vec() });
  assert.deepEqual(out, { saved: 3, failed: 0, items: 2 });
  assert.match(db.saved[0].embedding, /^\[0\.5,/);
});

test("a photo that fails is skipped, not retried forever, and the rest still save", async () => {
  const db = makeDb([{ item_id: "a", image_path: "bad" }, { item_id: "b", image_path: "ok" }]);
  const out = await indexImages({
    db,
    urlFor: (p) => p,
    download: async (u) => {
      if (u === "bad") throw new Error("404");
      return u;
    },
    embed: async () => vec()
  });
  assert.deepEqual(out, { saved: 1, failed: 1, items: 1 });
});

test("rejects wrong-sized or non-finite vectors", async () => {
  const db = makeDb([{ item_id: "a", image_path: "x" }, { item_id: "b", image_path: "y" }]);
  let n = 0;
  const out = await indexImages({ db, urlFor: (p) => p, download: async (u) => u, embed: async () => (n++ ? [1, 2] : [...vec().slice(1), Number.NaN]) });
  assert.equal(out.saved, 0);
  assert.equal(out.failed, 2);
});

test("a photo with no url is skipped", async () => {
  const db = makeDb([{ item_id: "a", image_path: "x" }]);
  const out = await indexImages({ db, urlFor: () => null, download: async () => 1, embed: async () => vec() });
  assert.equal(out.failed, 1);
});

test("saves the variant id with the photo when the database sends one", async () => {
  const db = makeDb([{ item_id: "a", image_path: "p1", variant_id: "v1" }, { item_id: "a", image_path: "p2", variant_id: null }]);
  await indexImages({ db, urlFor: (p) => p, download: async (u) => u, embed: async () => vec() });
  assert.equal(db.saved[0].variant_id, "v1");
  assert.equal(db.saved[1].variant_id, null);
});

test("leaves the variant column out when the database does not send it", async () => {
  const db = makeDb([{ item_id: "a", image_path: "p1" }]);
  await indexImages({ db, urlFor: (p) => p, download: async (u) => u, embed: async () => vec() });
  assert.equal("variant_id" in db.saved[0], false);
});
