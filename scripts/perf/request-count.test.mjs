import assert from "node:assert/strict";
import { test } from "node:test";
import { fixtures, startMockSupabase } from "./mock-supabase.mjs";
import { median, serialCount, serialHops } from "./metrics.mjs";

const r = (start, end) => ({ start, end });

test("serial requests and hops", () => {
  assert.equal(serialCount([r(0, 5), r(1, 6), r(2, 7)]), 0);
  assert.equal(serialHops([r(0, 5), r(1, 6), r(2, 7)]), 1);
  assert.equal(serialCount([r(0, 5), r(5, 9), r(10, 12)]), 2);
  assert.equal(serialHops([r(0, 5), r(5, 9), r(6, 8), r(10, 12)]), 3);
  assert.equal(serialHops([]), 0);
  assert.equal(median([9, 1, 5]), 5);
});

test("the stand-in database filters, orders, pages and picks columns", async () => {
  const db = await startMockSupabase();
  try {
    const shop = fixtures().public_businesses[3];
    const rows = await (await fetch(`${db.url}/rest/v1/public_items?select=id,price&business_id=eq.${shop.id}&order=price.desc&limit=3`)).json();
    assert.equal(rows.length, 3);
    assert.deepEqual(Object.keys(rows[0]), ["id", "price"]);
    assert.ok(rows[0].price >= rows[2].price);
    const missing = await fetch(`${db.url}/rest/v1/rpc/nothing_here`, { method: "POST", body: "{}" });
    assert.equal(missing.status, 404);
  } finally {
    db.close();
  }
});
