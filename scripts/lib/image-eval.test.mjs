import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { variantMarginTable, formatVariantMargin, bestMarginTable, formatBestMargin, formatTypeBoost, tuneTypeBoost, typeProbabilities, DIM, calibrate, formatWeights, tuneTextWeight, evaluateExtra, formatCalibration, formatReport, leaveOneOut, leaveProductOut, normalize, parseVector, rankItems, readLabelled, summarize } from "./image-eval.mjs";

const axis = (i, tilt = 0, j = (i + 1) % DIM) => {
  const v = new Array(DIM).fill(0);
  v[i] = 1;
  v[j] = tilt;
  return normalize(v);
};
const row = (itemId, path, vec) => ({ itemId, path, vec });

test("parseVector accepts arrays and pgvector strings and normalises", () => {
  const raw = new Array(DIM).fill(0);
  raw[0] = 3;
  raw[1] = 4;
  const fromArray = parseVector(raw);
  const fromText = parseVector(`[${raw.join(",")}]`);
  assert.ok(Math.abs(fromArray[0] - 0.6) < 1e-6);
  assert.deepEqual(Array.from(fromText), Array.from(fromArray));
});

test("parseVector rejects wrong length, non-numbers and zero vectors", () => {
  assert.throws(() => parseVector([1, 2]));
  assert.throws(() => parseVector(new Array(DIM).fill("x")));
  assert.throws(() => parseVector(new Array(DIM).fill(0)));
  assert.throws(() => parseVector("not json"));
});

test("rankItems scores a product by its best photo and skips the held-out row", () => {
  const rows = [row("a", "a1", axis(0)), row("a", "a2", axis(5)), row("b", "b1", axis(0, 0.2))];
  const full = rankItems(axis(0), rows);
  assert.equal(full[0].itemId, "a");
  assert.equal(full.length, 2);
  const held = rankItems(axis(0), rows, 0);
  assert.equal(held[0].itemId, "b");
});

test("leaveOneOut finds the product through its other photo", () => {
  const rows = [
    row("a", "a1", axis(0)),
    row("a", "a2", axis(0, 0.1)),
    row("b", "b1", axis(10)),
    row("b", "b2", axis(10, 0.1))
  ];
  const { results, skipped } = leaveOneOut(rows);
  assert.equal(skipped, 0);
  assert.equal(results.length, 4);
  assert.ok(results.every((r) => r.rank === 1 && r.predicted === r.itemId));
});

test("leaveOneOut skips products with a single photo and never matches the held-out photo itself", () => {
  const rows = [row("a", "a1", axis(0)), row("a", "a2", axis(20)), row("solo", "s1", axis(0))];
  const { results, skipped } = leaveOneOut(rows);
  assert.equal(skipped, 1);
  const first = results.find((r) => r.source === "a1");
  assert.equal(first.predicted, "solo");
  assert.equal(first.rank, 2);
});

test("evaluateExtra uses the full index without holding anything out", () => {
  const rows = [row("a", "a1", axis(0)), row("b", "b1", axis(3))];
  const out = evaluateExtra([{ itemId: "b", file: "b/x.jpg", vec: axis(3) }, { itemId: "a", file: "a/y.jpg", vec: axis(3) }], rows);
  assert.equal(out[0].rank, 1);
  assert.equal(out[1].rank, 2);
  assert.equal(out[1].predicted, "b");
});

test("rank is null when the true product is not indexed", () => {
  const out = evaluateExtra([{ itemId: "ghost", file: "g/x.jpg", vec: axis(0) }], [row("a", "a1", axis(0))]);
  assert.equal(out[0].rank, null);
});

test("summarize reports top-1, top-5, per product, per category and confused pairs", () => {
  const results = [
    { itemId: "a", rank: 1, predicted: "a", top: ["a"] },
    { itemId: "a", rank: 2, predicted: "b", top: ["b", "a"] },
    { itemId: "b", rank: 7, predicted: "a", top: ["a"] },
    { itemId: "b", rank: 1, predicted: "b", top: ["b"] }
  ];
  const s = summarize(results, {
    names: new Map([["a", "Alpha"], ["b", "Beta"]]),
    categories: new Map([["a", "food"], ["b", "tech"]]),
    skipped: 3
  });
  assert.equal(s.queries, 4);
  assert.equal(s.top1, 0.5);
  assert.equal(s.top5, 0.75);
  assert.equal(s.skipped, 3);
  assert.equal(s.products.length, 2);
  assert.equal(s.products[0].top1, 0.5);
  assert.deepEqual(s.categories.map((c) => c.category).sort(), ["food", "tech"]);
  assert.deepEqual(s.confusions.map((c) => [c.from, c.to, c.count]).sort(), [["a", "b", 1], ["b", "a", 1]]);
  assert.equal(s.confusions[0].fromName === "Alpha" || s.confusions[0].fromName === "Beta", true);
});

test("summarize counts repeated confusions and handles empty input", () => {
  const wrong = { itemId: "a", rank: 3, predicted: "b", top: ["b"] };
  const s = summarize([wrong, wrong, wrong]);
  assert.equal(s.confusions[0].count, 3);
  assert.equal(s.categories[0].category, "unknown");
  const empty = summarize([]);
  assert.equal(empty.top1, 0);
  assert.equal(empty.queries, 0);
});

test("formatReport prints the headline numbers and tables", () => {
  const s = summarize(
    [{ itemId: "a", rank: 1, predicted: "a", top: ["a"] }, { itemId: "a", rank: 2, predicted: "b", top: ["b", "a"] }],
    { names: new Map([["a", "Alpha"]]), categories: new Map([["a", "food"]]) }
  );
  const text = formatReport("run", s);
  assert.match(text, /top-1 50\.0%/);
  assert.match(text, /top-5 100\.0%/);
  assert.match(text, /by category/);
  assert.match(text, /Alpha/);
  assert.match(text, /most confused pairs/);
});

test("readLabelled embeds every image in folders named by product id and ignores other files", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "eval-"));
  try {
    await mkdir(path.join(dir, "p1"));
    await mkdir(path.join(dir, "p2"));
    await writeFile(path.join(dir, "p1", "one.jpg"), "x");
    await writeFile(path.join(dir, "p1", "notes.txt"), "x");
    await writeFile(path.join(dir, "p2", "two.PNG"), "y");
    await writeFile(path.join(dir, "stray.jpg"), "z");
    const seen = [];
    const out = await readLabelled(dir, async (buffer) => {
      seen.push(buffer.toString());
      return axis(0);
    });
    assert.deepEqual(out.map((o) => [o.itemId, o.file]), [["p1", "p1/one.jpg"], ["p2", "p2/two.PNG"]]);
    assert.deepEqual(seen, ["x", "y"]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("outcomes carry the top score and the true product score", () => {
  const rows = [row("a", "a1", axis(0)), row("a", "a2", axis(0, 0.5)), row("b", "b1", axis(0, 1))];
  const { results } = leaveOneOut(rows);
  const first = results[0];
  assert.ok(first.score >= first.trueScore);
  assert.ok(first.trueScore > 0.8);
  const ghost = evaluateExtra([{ itemId: "ghost", file: "g/x.jpg", vec: axis(0) }], rows)[0];
  assert.equal(ghost.trueScore, null);
  assert.ok(ghost.score > 0.9);
});

test("leaveProductOut returns the best score against other products only", () => {
  const rows = [row("a", "a1", axis(0)), row("a", "a2", axis(0)), row("b", "b1", axis(0, 1)), row("c", "c1", axis(40))];
  const scores = leaveProductOut(rows);
  assert.equal(scores.length, 4);
  assert.ok(scores[0] < 0.8 && scores[0] > 0.6);
  assert.ok(Math.abs(scores[3]) < 1e-9);
  assert.deepEqual(leaveProductOut([row("only", "o1", axis(0))]), []);
});

test("calibrate sweeps floors and recommends the lowest one with little junk", () => {
  const results = [{ trueScore: 0.95 }, { trueScore: 0.9 }, { trueScore: 0.8 }, { trueScore: 0.6 }, { trueScore: null }];
  const junk = [0.55, 0.6, 0.62, 0.7, 0.72, 0.75, 0.5, 0.52, 0.58, 0.66];
  const cal = calibrate(results, junk, { maxJunk: 0.1 });
  const at = (floor) => cal.table.find((r) => r.floor === floor);
  assert.equal(at(0.5).matchKept, 0.8);
  assert.equal(at(0.5).junkShown, 1);
  assert.equal(at(0.8).matchKept, 0.6);
  assert.equal(at(0.8).junkShown, 0);
  assert.equal(cal.recommended, 0.725);
  assert.match(formatCalibration(cal), /suggested IMAGE_SEARCH_MIN=0\.725/);
});

test("calibrate reports when no floor is safe", () => {
  const cal = calibrate([{ trueScore: 0.9 }], [0.99, 0.99, 0.99], { to: 0.9, maxJunk: 0 });
  assert.equal(cal.recommended, null);
  assert.match(formatCalibration(cal), /no floor keeps junk/);
});

test("a text vector lifts the right product above a look-alike photo", () => {
  const rows = [
    row("cola", "c1", axis(0)),
    row("cola", "c2", axis(0, 0.3)),
    row("fizz", "f1", axis(0, 0.05)),
    row("fizz", "f2", axis(0, 0.9))
  ];
  const text = new Map([["cola", axis(0)], ["fizz", axis(100)]]);
  const plain = leaveOneOut(rows).results.filter((r) => r.itemId === "cola");
  const blended = leaveOneOut(rows, { text, weight: 0.5 }).results.filter((r) => r.itemId === "cola");
  assert.deepEqual(plain.map((r) => r.rank), [2, 2]);
  assert.deepEqual(blended.map((r) => r.rank), [1, 1]);
});

test("tuneTextWeight recommends a weight when text separates look-alikes", () => {
  const rows = [
    row("cola", "c1", axis(0)),
    row("cola", "c2", axis(0, 0.3)),
    row("fizz", "f1", axis(0, 0.05)),
    row("fizz", "f2", axis(0, 0.9))
  ];
  const text = new Map([["cola", axis(0)], ["fizz", axis(100)]]);
  const tuned = tuneTextWeight(rows, text, [0, 0.5]);
  assert.equal(tuned.table[0].top1, 0);
  assert.equal(tuned.table[1].top1, 0.5);
  assert.equal(tuned.recommended, 0.5);
  assert.match(formatWeights(tuned), /suggested IMAGE_SEARCH_TEXT_WEIGHT=0\.5/);
});

test("tuneTextWeight keeps 0 when text does not help", () => {
  const rows = [row("a", "a1", axis(0)), row("a", "a2", axis(0, 0.1)), row("b", "b1", axis(9)), row("b", "b2", axis(9, 0.1))];
  const tuned = tuneTextWeight(rows, new Map(), [0, 0.5]);
  assert.equal(tuned.recommended, 0);
  assert.match(formatWeights(tuned), /keep IMAGE_SEARCH_TEXT_WEIGHT=0/);
});

test("typeProbabilities puts nearly all weight on the closest type and sums to 1", () => {
  const vecs = new Map([["bottle", axis(0)], ["shirt", axis(50)]]);
  const probs = typeProbabilities(axis(0), vecs);
  assert.ok(probs.get("bottle") > 0.999);
  assert.ok(Math.abs([...probs.values()].reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.equal(typeProbabilities(axis(0), new Map()).size, 0);
});

test("the type boost lifts the product whose type matches the photo", () => {
  const rows = [
    row("flask", "f1", axis(0)),
    row("flask", "f2", axis(0, 0.3)),
    row("shirt", "s1", axis(0, 0.05)),
    row("shirt", "s2", axis(0, 0.9))
  ];
  const types = { vecs: new Map([["bottle", axis(0)], ["top", axis(100)]]), typeOf: new Map([["flask", "bottle"], ["shirt", "top"]]) };
  const plain = leaveOneOut(rows).results.filter((r) => r.itemId === "flask").map((r) => r.rank);
  const boosted = leaveOneOut(rows, { types, typeBoost: 0.2 }).results.filter((r) => r.itemId === "flask").map((r) => r.rank);
  assert.deepEqual(plain, [2, 2]);
  assert.deepEqual(boosted, [1, 1]);
});

test("items without a type get no boost and the score never exceeds 1", () => {
  const rows = [row("a", "a1", axis(0)), row("a", "a2", axis(0)), row("b", "b1", axis(40)), row("b", "b2", axis(40))];
  const types = { vecs: new Map([["t", axis(0)]]), typeOf: new Map([["a", "t"]]) };
  const results = leaveOneOut(rows, { types, typeBoost: 0.5 }).results;
  assert.ok(results.every((r) => r.score <= 1));
  assert.ok(results.every((r) => r.rank === 1));
});

test("tuneTypeBoost recommends a boost only when it beats image-only and reports coverage", () => {
  const rows = [row("flask", "f1", axis(0)), row("flask", "f2", axis(0, 0.3)), row("shirt", "s1", axis(0, 0.05)), row("shirt", "s2", axis(0, 0.9))];
  const types = { vecs: new Map([["bottle", axis(0)], ["top", axis(100)]]), typeOf: new Map([["flask", "bottle"], ["shirt", "top"]]) };
  const tuned = tuneTypeBoost(rows, types, [0, 0.2]);
  assert.equal(tuned.typed, 2);
  assert.equal(tuned.items, 2);
  assert.equal(tuned.recommended, 0.2);
  assert.match(formatTypeBoost(tuned), /suggested IMAGE_SEARCH_TYPE_BOOST=0\.2/);
  const none = tuneTypeBoost(rows, { vecs: new Map(), typeOf: new Map() }, [0, 0.2]);
  assert.equal(none.recommended, 0);
  assert.equal(none.typed, 0);
  assert.match(formatTypeBoost(none), /does not help/);
});

test("bestMarginTable finds the smallest gap that is reliable and reports coverage", () => {
  const rows = [
    row("a", "a1", axis(0)),
    row("a", "a2", axis(0, 0.05)),
    row("b", "b1", axis(10)),
    row("b", "b2", axis(10, 0.05)),
    row("c", "c1", axis(20)),
    row("c", "c2", axis(20, 0.05))
  ];
  const result = bestMarginTable(rows, [0.01, 0.5]);
  assert.equal(result.queries, 6);
  assert.equal(result.table[0].coverage, 1);
  assert.equal(result.table[0].precision, 1);
  assert.equal(result.table[1].coverage, 1);
  assert.equal(result.recommended, 0.01);
  assert.match(formatBestMargin(result), /suggested BEST_MARGIN=0\.01/);
});

test("bestMarginTable refuses a single best match when look-alikes make it unreliable", () => {
  const rows = [row("a", "a1", axis(0)), row("a", "a2", axis(30)), row("b", "b1", axis(0, 0.01)), row("b", "b2", axis(30, 0.01))];
  const result = bestMarginTable(rows, [0.01, 0.05]);
  assert.equal(result.recommended, null);
  assert.match(formatBestMargin(result), /never show a single best match/);
});

test("variantMarginTable measures how reliably the closest variant leads its siblings", () => {
  const vrow = (itemId, path, vec, variantId) => ({ itemId, path, vec, variantId });
  const rows = [
    vrow("a", "r1", axis(0), "red"),
    vrow("a", "r2", axis(0, 0.1), "red"),
    vrow("a", "b1", axis(5), "blue"),
    vrow("a", "b2", axis(5, 0.1), "blue"),
    vrow("b", "x", axis(9), null)
  ];
  const result = variantMarginTable(rows, [0.1, 0.9]);
  assert.equal(result.queries, 4);
  assert.equal(result.table[0].precision, 1);
  assert.equal(result.recommended, 0.1);
  assert.match(formatVariantMargin(result), /suggested IMAGE_SEARCH_VARIANT_MARGIN=0.1/);
});

test("variantMarginTable says so when there is nothing to tune", () => {
  const result = variantMarginTable([row("a", "p", axis(0))]);
  assert.equal(result.queries, 0);
  assert.equal(result.recommended, null);
  assert.match(formatVariantMargin(result), /no variant photos/);
});

test("variantMarginTable never recommends a margin that is often wrong", () => {
  const vrow = (itemId, path, vec, variantId) => ({ itemId, path, vec, variantId });
  const rows = [vrow("a", "r1", axis(0), "red"), vrow("a", "b1", axis(0, 0.01), "blue"), vrow("a", "g1", axis(0, 0.02), "green")];
  assert.equal(variantMarginTable(rows, [0.0001], { minPrecision: 1 }).recommended, null);
});

test("leave-one-out ignores augmented copies as queries and never ranks a photo against its own copy", () => {
  const rows = [
    { itemId: "a", path: "1", base: "1", aug: null, vec: axis(0) },
    { itemId: "a", path: "2", base: "2", aug: null, vec: axis(0, 0.2) },
    { itemId: "b", path: "3", base: "3", aug: null, vec: axis(3) },
    { itemId: "b", path: "4", base: "4", aug: null, vec: axis(3, 0.2) },
    { itemId: "b", path: "1#aug:dim", base: "1", aug: "dim", vec: axis(0, 0.01) }
  ];
  const { results } = leaveOneOut(rows);
  assert.equal(results.length, 4);
  const first = results.find((r) => r.source === "1");
  assert.equal(first.predicted, "a");
});

test("a lone real photo with only copies still counts as a single photo", () => {
  const rows = [
    { itemId: "a", path: "1", base: "1", aug: null, vec: axis(0) },
    { itemId: "a", path: "1#aug:dim", base: "1", aug: "dim", vec: axis(0, 0.1) }
  ];
  assert.equal(leaveOneOut(rows).results.length, 0);
});
