import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FILE, build, rows } from "./gen-search-synonyms.mjs";

test("the synonyms migration matches the lists it is generated from", () => {
  assert.equal(readFileSync(FILE, "utf8"), build());
});

test("a word has no synonym equal to itself and weights stay within bounds", () => {
  for (const r of rows()) {
    assert.notEqual(r.from, r.to);
    assert.ok(r.weight >= 0.2 && r.weight <= 0.6);
  }
});

test("couch leads to sofa first", () => {
  assert.equal(rows().find((r) => r.from === "couch").to, "sofa");
});
