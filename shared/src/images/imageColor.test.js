import { test } from "node:test";
import assert from "node:assert/strict";
import { COLORS, colorName, dominantColors } from "./imageColor.js";

const fill = (rgb, count) => Array.from({ length: count }, () => rgb).flat();
const pixels = (...parts) => Uint8Array.from(parts.flat());

test("names the basic colours", () => {
  assert.equal(colorName(0, 0, 0), "black");
  assert.equal(colorName(255, 255, 255), "white");
  assert.equal(colorName(128, 128, 128), "grey");
  assert.equal(colorName(220, 20, 30), "red");
  assert.equal(colorName(255, 140, 0), "orange");
  assert.equal(colorName(250, 230, 20), "yellow");
  assert.equal(colorName(30, 160, 60), "green");
  assert.equal(colorName(20, 60, 220), "blue");
  assert.equal(colorName(130, 40, 200), "purple");
  assert.equal(colorName(255, 105, 180), "pink");
  assert.equal(colorName(110, 70, 35), "brown");
  assert.equal(colorName(225, 205, 170), "beige");
  assert.ok(COLORS.includes(colorName(10, 200, 200)));
});

test("ignores a white background and keeps the product colours", () => {
  const rgb = pixels(fill([255, 255, 255], 700), fill([220, 20, 30], 270), fill([20, 60, 220], 30));
  assert.deepEqual(dominantColors(rgb), ["red"]);
  assert.deepEqual(dominantColors(rgb, { minShare: 0.1 }), ["red", "blue"]);
});

test("a white product on a white background is white", () => {
  assert.deepEqual(dominantColors(pixels(fill([255, 255, 255], 1000))), ["white"]);
});

test("returns the top colours of a photo without a white background", () => {
  const rgb = pixels(fill([30, 160, 60], 600), fill([0, 0, 0], 300), fill([220, 20, 30], 100));
  assert.deepEqual(dominantColors(rgb), ["green", "black"]);
  assert.deepEqual(dominantColors(new Uint8Array(0)), []);
});

test("sampling every few pixels gives the same answer", () => {
  const rgb = pixels(fill([220, 20, 30], 900), fill([20, 60, 220], 100));
  assert.deepEqual(dominantColors(rgb, { step: 4 }), dominantColors(rgb));
});
