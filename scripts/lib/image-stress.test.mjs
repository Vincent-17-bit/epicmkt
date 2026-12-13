import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { augmentVerdict, formatStress, pickSample, stressEval } from "./image-stress.mjs";
import { formatJunk, junkScores } from "./image-eval.mjs";

const unit = (...v) => {
  const n = Math.hypot(...v);
  return Float32Array.from(v.map((x) => x / n));
};

test("pickSample drops single-photo products and spreads the limit", () => {
  const rows = [
    ...Array.from({ length: 10 }, (_, i) => ({ itemId: "a", path: `a${i}` })),
    { itemId: "solo", path: "s" }
  ];
  assert.equal(pickSample(rows, 0).length, 10);
  assert.ok(pickSample(rows, 0).every((r) => r.itemId === "a"));
  const some = pickSample(rows, 4);
  assert.equal(some.length, 4);
  assert.equal(new Set(some.map((r) => r.index)).size, 4);
});

test("stressEval scores each degradation against the index without the query photo", async () => {
  const rows = [
    { itemId: "a", path: "1", vec: unit(1, 0) },
    { itemId: "a", path: "2", vec: unit(1, 0.1) },
    { itemId: "b", path: "3", vec: unit(0, 1) },
    { itemId: "b", path: "4", vec: unit(0.1, 1) }
  ];
  const buffer = await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 1, g: 2, b: 3 } } }).png().toBuffer();
  const photos = [{ index: 0, itemId: "a", buffer }];
  let calls = 0;
  const embed = async () => {
    calls += 1;
    return calls === 1 ? [1, 0] : [0, 1];
  };
  const table = await stressEval({ rows, photos, embed, names: ["clean", "dim"] });
  assert.deepEqual(table.map((r) => [r.name, r.top1]), [["clean", 1], ["dim", 0]]);
  assert.equal(table[1].top5, 1);
  assert.match(formatStress(table), /dim\s+1\s+0\.0%\s+100\.0%\s+-100\.0 pts/);
});

test("junkScores takes each photo's best score and formatJunk summarises", () => {
  const rows = [{ itemId: "a", path: "1", vec: unit(1, 0) }];
  const scores = junkScores([unit(1, 0), unit(1, 1)], rows);
  assert.equal(scores.length, 2);
  assert.ok(scores[0] > scores[1]);
  assert.match(formatJunk(scores), /junk photos 2 {3}highest 1\.000/);
  assert.equal(formatJunk([]), "no junk photos found");
});

test("pickSample never queries with an augmented copy", () => {
  const rows = [
    { itemId: "a", path: "1", base: "1", aug: null },
    { itemId: "a", path: "2", base: "2", aug: null },
    { itemId: "a", path: "1#aug:dim", base: "1", aug: "dim" }
  ];
  assert.deepEqual(pickSample(rows, 0).map((r) => r.index), [0, 1]);
});

test("stressEval also scores an index with augmented copies, never using the query's own copy", async () => {
  const real = [
    { itemId: "a", path: "1", base: "1", aug: null, vec: unit(1, 0) },
    { itemId: "a", path: "2", base: "2", aug: null, vec: unit(1, 0.1) },
    { itemId: "b", path: "3", base: "3", aug: null, vec: unit(0, 1) },
    { itemId: "b", path: "4", base: "4", aug: null, vec: unit(0.1, 1) }
  ];
  const copy = { itemId: "a", path: "1#aug:dim", base: "1", aug: "dim", vec: unit(1, 0.3) };
  const buffer = await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 1, g: 2, b: 3 } } }).png().toBuffer();
  const photos = [{ index: 0, itemId: "a", buffer }];
  const embed = async () => [0.2, 1];
  const table = await stressEval({ rows: real, alt: [...real, copy], photos, embed, names: ["dim"] });
  assert.equal(table[0].top1, 0);
  assert.equal(table[0].alt.top1, 0);
  const near = async () => [1, 0.2];
  const closer = await stressEval({ rows: real, alt: [...real, copy], photos, embed: near, names: ["dim"] });
  assert.equal(closer[0].alt.top1, 1);
});

test("augmentVerdict keeps copies only when stress improves and clean does not drop", () => {
  const row = (name, top1, alt) => ({ name, top1, top5: 1, alt: { top1: alt, top5: 1 } });
  assert.equal(augmentVerdict([row("clean", 0.9, 0.9), row("dim", 0.5, 0.7)]).keep, true);
  assert.equal(augmentVerdict([row("clean", 0.9, 0.88), row("dim", 0.5, 0.7)]).keep, false);
  assert.equal(augmentVerdict([row("clean", 0.9, 0.9), row("dim", 0.5, 0.5)]).keep, false);
  assert.equal(augmentVerdict([{ name: "clean", top1: 1, top5: 1 }]).keep, false);
  assert.match(formatStress([row("clean", 0.9, 0.9), row("dim", 0.5, 0.7)]), /keep --augment/);
});
