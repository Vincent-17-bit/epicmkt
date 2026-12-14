import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { DEGRADATIONS, SIZE, degrade, square } from "./image-degrade.mjs";

const photo = () => sharp({ create: { width: 300, height: 200, channels: 3, background: { r: 200, g: 40, b: 40 } } }).png().toBuffer();

test("square makes a fixed square image", async () => {
  const meta = await sharp(await square(await photo())).metadata();
  assert.equal(meta.width, SIZE);
  assert.equal(meta.height, SIZE);
});

for (const name of Object.keys(DEGRADATIONS)) {
  test(`${name} returns a readable image`, async () => {
    const out = await degrade(await photo(), name);
    const meta = await sharp(out).metadata();
    assert.ok(meta.width > 50 && meta.height > 50);
  });
}

test("dim is darker and clean is unchanged", async () => {
  const base = await square(await photo());
  const mean = async (b) => (await sharp(b).stats()).channels[0].mean;
  assert.ok((await mean(await degrade(await photo(), "dim"))) < (await mean(base)) * 0.5);
  assert.equal(Math.round(await mean(await degrade(await photo(), "clean"))), Math.round(await mean(base)));
});

test("an unknown degradation is rejected", async () => {
  await assert.rejects(degrade(await photo(), "nope"), /unknown degradation/);
});
