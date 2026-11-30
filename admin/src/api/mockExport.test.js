import { test } from "node:test";
import assert from "node:assert/strict";
import { exportDataset } from "./mockExport.js";

test("the demo export loads and returns every business as csv", async () => {
  const result = await exportDataset({ dataset: "businesses" });
  assert.ok(result.rows > 0);
  assert.equal(result.text.split("\n")[0].startsWith("id,seller_id,slug"), true);
  assert.match(result.filename, /^epicmkt-businesses-\d{8}\.csv$/);
});

test("an unknown dataset is refused", async () => {
  await assert.rejects(() => exportDataset({ dataset: "orders" }), { code: "bad_request" });
});
