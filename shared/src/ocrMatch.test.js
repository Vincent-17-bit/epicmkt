import { test } from "node:test";
import assert from "node:assert/strict";
import { OCR_BOOST, boostResults, matchesText, ocrTerms } from "./ocrMatch.js";

test("ocrTerms keeps distinct brand-like words and drops noise", () => {
  assert.deepEqual(ocrTerms("YETI  Rambler® 36 oz — The Original, NET WT 500g yeti"), ["yeti", "rambler", "500g"]);
  assert.deepEqual(ocrTerms(""), []);
  assert.deepEqual(ocrTerms(null), []);
  assert.deepEqual(ocrTerms("12 345 ab"), []);
});

test("ocrTerms folds accents and caps the count", () => {
  assert.deepEqual(ocrTerms("Café Crème"), ["cafe", "creme"]);
  assert.equal(ocrTerms(Array.from({ length: 40 }, (_, i) => `word${i}`).join(" ")).length, 12);
});

test("matchesText finds a whole word, or a long term inside a longer word", () => {
  assert.equal(matchesText(["yeti"], "Yeti Rambler", null), true);
  assert.equal(matchesText(["yet"], "Yeti Rambler"), false);
  assert.equal(matchesText(["rambler"], "ramblers bottle"), true);
  assert.equal(matchesText(["cola"], "Colander"), false);
  assert.equal(matchesText(["yeti"], undefined, ""), false);
  assert.equal(matchesText(["bottle"], "Steel", "Bottle Co"), true);
});

test("boostResults lifts matching products and keeps order otherwise", () => {
  const items = [
    { id: "a", name: "Plain Bottle", brand: null, similarity: 0.8 },
    { id: "b", name: "Rambler 36", brand: "Yeti", similarity: 0.75 },
    { id: "c", name: "Mug", brand: "Other", similarity: 0.7 }
  ];
  const out = boostResults(items, ["yeti"]);
  assert.deepEqual(out.map((i) => i.id), ["b", "a", "c"]);
  assert.equal(out[0].similarity, 0.75 + OCR_BOOST);
  assert.equal(out[0].boosted, true);
  assert.equal(out[1].boosted, undefined);
  assert.equal(items[1].similarity, 0.75);
});

test("boostResults leaves results alone with no terms or no boost, and caps similarity at 1", () => {
  const items = [{ id: "a", name: "Yeti", similarity: 0.95 }];
  assert.equal(boostResults(items, []), items);
  assert.equal(boostResults(items, ["yeti"], 0), items);
  assert.equal(boostResults(items, ["yeti"], 0.2)[0].similarity, 1);
});
