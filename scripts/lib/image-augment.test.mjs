import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { NAMES, addAugmentations, augment, augmentPath, parseAugPath, planAugmentation, trimAugmentation } from "./image-augment.mjs";

const photo = () => sharp({ create: { width: 120, height: 90, channels: 3, background: { r: 200, g: 120, b: 60 } } }).png().toBuffer();
const mean = async (b) => (await sharp(b).stats()).channels[0].mean;

test("dim darkens, bright lightens, rotate changes the frame", async () => {
  const base = await photo();
  assert.ok((await mean(await augment(base, "dim"))) < (await mean(base)));
  assert.ok((await mean(await augment(base, "bright"))) > (await mean(base)));
  const meta = await sharp(await augment(base, "rotate")).metadata();
  assert.ok(meta.width > 120);
});

test("an unknown augmentation is rejected", async () => {
  await assert.rejects(augment(await photo(), "nope"), /unknown augmentation/);
});

test("augmented paths round trip and plain paths are untouched", () => {
  assert.equal(augmentPath("a/b.jpg", "dim"), "a/b.jpg#aug:dim");
  assert.deepEqual(parseAugPath("a/b.jpg#aug:dim"), { base: "a/b.jpg", aug: "dim" });
  assert.deepEqual(parseAugPath("a/b.jpg"), { base: "a/b.jpg", aug: null });
});

const media = [
  { id: "2", item_id: "i1", kind: "image", path: "p2", sort: 1, created_at: "t" },
  { id: "1", item_id: "i1", kind: "image", path: "p1", sort: 0, created_at: "t" },
  { id: "3", item_id: "i1", kind: "video", path: "v", sort: 0, created_at: "t" }
];

test("plans copies of only the first photo, tagged by name", () => {
  const plan = planAugmentation({ media, embeddings: [{ item_id: "i1", image_path: "p1", variant_id: "v1" }, { item_id: "i1", image_path: "p2" }] });
  assert.deepEqual(plan.map((p) => p.image_path), NAMES.map((n) => `p1#aug:${n}`));
  assert.equal(plan[0].variant_id, "v1");
  assert.equal(plan[0].source, "p1");
});

test("stays within the cap and never repeats a copy", () => {
  const real = Array.from({ length: 6 }, (_, i) => ({ item_id: "i1", image_path: i === 0 ? "p1" : `x${i}` }));
  assert.equal(planAugmentation({ media, embeddings: real }).length, 2);
  assert.equal(planAugmentation({ media, embeddings: [...real, { item_id: "i1", image_path: "p1#aug:dim" }] }).length, 1);
  const full = Array.from({ length: 8 }, (_, i) => ({ item_id: "i1", image_path: i === 0 ? "p1" : `x${i}` }));
  assert.deepEqual(planAugmentation({ media, embeddings: full }), []);
});

test("skips items whose first photo is not indexed", () => {
  assert.deepEqual(planAugmentation({ media, embeddings: [{ item_id: "i1", image_path: "p2" }] }), []);
});

test("trims copies when real photos have since filled the cap, rotate first", () => {
  const embeddings = [
    ...Array.from({ length: 7 }, (_, i) => ({ item_id: "i1", image_path: `r${i}` })),
    { item_id: "i1", image_path: "r0#aug:dim" },
    { item_id: "i1", image_path: "r0#aug:bright" },
    { item_id: "i1", image_path: "r0#aug:rotate" }
  ];
  assert.deepEqual(trimAugmentation({ embeddings }), [{ item_id: "i1", image_path: "r0#aug:rotate" }, { item_id: "i1", image_path: "r0#aug:bright" }]);
  assert.deepEqual(trimAugmentation({ embeddings: embeddings.slice(0, 8) }), []);
});

test("never trims real photos", () => {
  const embeddings = Array.from({ length: 10 }, (_, i) => ({ item_id: "i1", image_path: `r${i}` }));
  assert.deepEqual(trimAugmentation({ embeddings }), []);
});

test("addAugmentations embeds each copy, downloads a source once, and skips failures", async () => {
  const saved = [];
  let downloads = 0;
  const targets = [
    { item_id: "i1", source: "p1", image_path: "p1#aug:dim", name: "dim", variant_id: null },
    { item_id: "i1", source: "p1", image_path: "p1#aug:bright", name: "bright", variant_id: "v" },
    { item_id: "i2", source: "p9", image_path: "p9#aug:dim", name: "dim", variant_id: null }
  ];
  const out = await addAugmentations({
    targets,
    download: async (p) => {
      downloads += 1;
      if (p === "p9") throw new Error("404");
      return photo();
    },
    embed: async () => new Array(512).fill(0.1),
    save: async (rows) => saved.push(...rows),
    model: "m",
    literal: (v) => `[${v.length}]`
  });
  assert.deepEqual(out, { saved: 2, failed: 1 });
  assert.equal(downloads, 2);
  assert.equal(saved[1].variant_id, "v");
  assert.equal(saved[0].embedding, "[512]");
});
