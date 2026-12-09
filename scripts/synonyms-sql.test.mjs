import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MIGRATION, currentBlock, generatedBlock, synonymRows } from "./synonyms-sql.mjs";

test("migration 0187 carries exactly the synonym table of shared/src/search/synonyms.js", () => {
  const block = currentBlock(readFileSync(MIGRATION, "utf8"));
  assert.ok(block, "the generated block is in the migration");
  assert.equal(block, generatedBlock(), "run: node scripts/synonyms-sql.mjs --write");
});

test("the database rows are one-way and carry no forbidden pair", () => {
  const rows = synonymRows();
  const has = (a, b) => rows.some((r) => r.from === a && r.to === b);
  assert.ok(has("couch", "sofa") && has("tv", "television") && has("runinga", "tv"));
  assert.ok(!has("tv", "screen") && !has("runinga", "screen") && !has("monitor", "screen"));
  assert.ok(rows.every((r) => r.weight >= 0 && r.weight <= 1 && r.from !== r.to));
});
