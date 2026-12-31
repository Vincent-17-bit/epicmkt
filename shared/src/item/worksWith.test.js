import test from "node:test";
import assert from "node:assert/strict";
import { checkWorksWith, cleanWorksWith, emptyWorksWith, worksWithForm, worksWithTitle } from "./worksWith.js";

test("nothing filled in is no block", () => {
  assert.deepEqual(checkWorksWith(emptyWorksWith()), { ok: true, value: null, errors: {} });
});

test("a partner builds the block, required by default", () => {
  const r = checkWorksWith({ ...emptyWorksWith(), label: "Alexa", partner: "Alexa device", result: "Alexa, turn on the lights." });
  assert.equal(r.ok, true);
  assert.deepEqual(r.value, { label: "Alexa", partner: { name: "Alexa device", required: true }, result: "Alexa, turn on the lights." });
});

test("optional partner is kept as optional", () => {
  assert.equal(checkWorksWith({ partner: "Hub", required: false }).value.partner.required, false);
});

test("a result without a partner is refused", () => {
  const r = checkWorksWith({ result: "Does things" });
  assert.equal(r.ok, false);
  assert.equal(r.errors.partner, "required");
});

test("fits list alone is fine, trimmed and de-duplicated", () => {
  const r = checkWorksWith({ fits: [" Toyota Fielder ", "toyota fielder", "Axio", ""] });
  assert.deepEqual(r.value, { fits: ["Toyota Fielder", "Axio"] });
});

test("limits", () => {
  assert.equal(checkWorksWith({ partner: "x".repeat(61) }).errors.partner, "too_long");
  assert.equal(checkWorksWith({ fits: Array.from({ length: 31 }, (_, i) => `m${i}`) }).errors.fits, "too_many");
  assert.equal(checkWorksWith({ fits: ["y".repeat(41)] }).errors.fits, "too_long");
});

test("stored values round trip and title reads well", () => {
  const stored = { label: "Alexa", partner: { name: "Echo", required: true }, fits: ["A"] };
  assert.deepEqual(cleanWorksWith(stored), stored);
  assert.deepEqual(worksWithForm(null).fits, []);
  assert.equal(worksWithTitle(stored), "Works with Alexa");
  assert.equal(worksWithTitle({ fits: ["A"] }), "Compatibility");
});

test("a one-line note can explain a compatible list on its own, but a result still needs the other product", () => {
  const ok = checkWorksWith({ fits: ["iPhone 15"], note: "Snap-fit, all buttons covered" });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.value, { note: "Snap-fit, all buttons covered", fits: ["iPhone 15"] });
  assert.equal(checkWorksWith({ note: "Alone" }).errors.partner, "required");
  assert.equal(checkWorksWith({ fits: ["A"], result: "Does things" }).errors.partner, "required");
});

test("the other product's picture rides along with the partner, and never without one", () => {
  const stored = { partner: { name: "Echo", required: true, image: "8c1f0c1e-0000-4000-8000-000000000001" } };
  assert.deepEqual(cleanWorksWith(stored), stored);
  assert.equal(worksWithForm(stored).image, stored.partner.image);
  assert.equal(checkWorksWith({ fits: ["A"], image: "x" }).value.partner, undefined);
  assert.equal("image" in checkWorksWith({ partner: "Echo", image: 5 }).value.partner, false);
});
