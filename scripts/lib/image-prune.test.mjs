import test from "node:test";
import assert from "node:assert/strict";
import { planPrune, runPrune } from "./image-prune.mjs";

const media = [
  { item_id: "a", path: "p1", kind: "image" },
  { item_id: "a", path: "p2", kind: "image" },
  { item_id: "b", path: "q1", kind: "image" },
  { item_id: "b", path: "v1", kind: "video" }
];
const e = (item_id, image_path) => ({ item_id, image_path });

test("keeps photos that still exist and finds the ones that are gone", () => {
  const out = planPrune({ embeddings: [e("a", "p1"), e("a", "p2"), e("a", "gone"), e("b", "q1"), e("b", "q2")], media, maxShare: 0.9 });
  assert.deepEqual(out.stale.map((r) => r.image_path), ["gone", "q2"]);
  assert.equal(out.blocked, null);
});

test("an augmented copy lives as long as its source photo", () => {
  const out = planPrune({ embeddings: [e("a", "p1"), e("a", "p1#aug:dim"), e("a", "old#aug:dim")], media, maxShare: 0.9 });
  assert.deepEqual(out.stale.map((r) => r.image_path), ["old#aug:dim"]);
});

test("a photo path under another item does not count", () => {
  assert.deepEqual(planPrune({ embeddings: [e("b", "p1"), e("a", "p1")], media, maxShare: 0.9 }).stale.map((r) => r.item_id), ["b"]);
});

test("a video record does not keep an embedding alive", () => {
  assert.deepEqual(planPrune({ embeddings: [e("b", "v1")], media, maxShare: 1 }).stale.length, 1);
});

test("refuses to delete when no photo records were read", () => {
  const out = planPrune({ embeddings: [e("a", "p1")], media: [] });
  assert.deepEqual(out.stale, []);
  assert.match(out.blocked, /refusing/);
});

test("refuses to delete more than half of everything", () => {
  const out = planPrune({ embeddings: [e("a", "x1"), e("a", "x2"), e("a", "p1")], media });
  assert.deepEqual(out.stale, []);
  assert.match(out.blocked, /too many/);
});

test("nothing to do on an empty index", () => {
  assert.deepEqual(planPrune({ embeddings: [], media }), { stale: [], blocked: null });
});

test("runPrune only reports unless asked to apply", async () => {
  const removed = [];
  const args = { embeddings: [e("a", "p1"), e("a", "p2"), e("b", "q1"), e("a", "gone")], media, remove: async (r) => removed.push(r.image_path) };
  assert.deepEqual(await runPrune({ ...args, apply: false }), { stale: 1, removed: 0, blocked: null });
  assert.deepEqual(removed, []);
  assert.deepEqual(await runPrune({ ...args, apply: true }), { stale: 1, removed: 1, blocked: null });
  assert.deepEqual(removed, ["gone"]);
});

test("runPrune deletes nothing when blocked", async () => {
  const removed = [];
  const out = await runPrune({ embeddings: [e("a", "x")], media: [], remove: async (r) => removed.push(r), apply: true });
  assert.equal(out.removed, 0);
  assert.ok(out.blocked);
  assert.deepEqual(removed, []);
});
