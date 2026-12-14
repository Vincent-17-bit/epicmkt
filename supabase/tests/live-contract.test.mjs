// supabase/live-contract.json must list exactly the columns of the public views that the migrations produce.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { currentContract } from "../../scripts/gen-live-contract.mjs";

test("the live-contract manifest is up to date (run: node scripts/gen-live-contract.mjs)", async () => {
  const saved = JSON.parse(readFileSync(new URL("../live-contract.json", import.meta.url), "utf8"));
  assert.deepEqual(saved, await currentContract());
});
