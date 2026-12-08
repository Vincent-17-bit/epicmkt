import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createDatabase, connect, seedFixtures, tx, sql, rejects, ids, asA, asAdmin } from "./db.mjs";

// Migration 0187: the admin side of the "needs a type" queue the backfill (0186) fills.
let c;
before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_test_type_review" }));
  await seedFixtures(c);
});
after(async () => { await c.end(); });
beforeEach(async () => { await sql(c, `delete from item_type_review; delete from flash_sales; delete from item_history; delete from items`); });

const as = (w, text, params) => tx(c, w, (k) => sql(k, text, params), { commit: true });
const queued = async (name, reason = "no_match", candidates = []) => {
  const id = randomUUID();
  await sql(c, `insert into items (id, business_id, name, price, draft, visible) values ($1, $2, $3, 100, false, true)`, [id, ids.bizA, name]);
  await sql(c, `update items set spec_gate_exempt = true where id = $1`, [id]);
  await sql(c, `insert into item_type_review (item_id, business_id, item_name, reason, candidates) values ($1, $2, $3, $4, $5::jsonb)`, [id, ids.bizA, name, reason, JSON.stringify(candidates)]);
  return id;
};

test("admin lists the pending queue with the shop and the candidate types", async () => {
  await queued("Mystery thing");
  await queued("Bread 400g", "several_match", ["bread", "other"]);
  const rows = (await as(asAdmin, `select admin_item_type_review_list() as r`))[0].r;
  assert.equal(rows.length, 2);
  const b = rows.find((r) => r.itemName === "Bread 400g");
  assert.equal(b.reason, "several_match");
  assert.deepEqual(b.candidates, ["bread", "other"]);
  assert.equal(b.status, "pending");
  assert.ok(b.businessName);
  assert.ok(b.businessId);
});

test("choosing a type sets it on the live item, closes the entry, and audits it", async () => {
  const id = await queued("Hand-made basket");
  await as(asAdmin, `select admin_resolve_item_type_review($1, 'other')`, [id]);
  assert.equal((await sql(c, `select product_type_id as t from items where id = $1`, [id]))[0].t, "other");
  assert.equal((await sql(c, `select visible from items where id = $1`, [id]))[0].visible, true, "still live");
  const q = (await sql(c, `select status, resolved_at from item_type_review where item_id = $1`, [id]))[0];
  assert.equal(q.status, "resolved");
  assert.ok(q.resolved_at);
  assert.equal((await as(asAdmin, `select admin_item_type_review_list() as r`))[0].r.length, 0, "pending list is empty");
  assert.equal((await as(asAdmin, `select admin_item_type_review_list('resolved') as r`))[0].r.length, 1);
});

test("a type whose required details the item does not have is refused, the item stays live and the entry stays pending", async () => {
  const id = await queued("Bread 400g");   // the real "bread" type requires ingredients and allergens
  await rejects(c, asAdmin, `select admin_resolve_item_type_review($1, 'bread')`, [id], /publish_blocked/);
  const item = (await sql(c, `select product_type_id as t, visible from items where id = $1`, [id]))[0];
  assert.deepEqual(item, { t: null, visible: true });
  assert.equal((await sql(c, `select status from item_type_review where item_id = $1`, [id]))[0].status, "pending");
});

test("an unknown or inactive type, a closed entry and a missing entry are refused with a clear code", async () => {
  const id = await queued("Mystery thing");
  await rejects(c, asAdmin, `select admin_resolve_item_type_review($1, 'no-such-type')`, [id], /unknown_product_type/);
  await rejects(c, asAdmin, `select admin_resolve_item_type_review($1, null)`, [id], /unknown_product_type/);
  await as(asAdmin, `select admin_resolve_item_type_review($1, 'other')`, [id]);
  await rejects(c, asAdmin, `select admin_resolve_item_type_review($1, 'other')`, [id], /review_closed/);
  await rejects(c, asAdmin, `select admin_resolve_item_type_review($1, 'other')`, [randomUUID()], /review_not_found/);
});

test("dismissing closes the entry without touching the item", async () => {
  const id = await queued("Mystery thing");
  await as(asAdmin, `select admin_dismiss_item_type_review($1, 'seller will fix it')`, [id]);
  assert.equal((await sql(c, `select product_type_id as t from items where id = $1`, [id]))[0].t, null);
  assert.equal((await sql(c, `select status from item_type_review where item_id = $1`, [id]))[0].status, "dismissed");
  await rejects(c, asAdmin, `select admin_dismiss_item_type_review($1, 'again')`, [id], /review_closed/);
});

test("only admins can use it; sellers and anon cannot", async () => {
  const id = await queued("Mystery thing");
  await rejects(c, asA, `select admin_item_type_review_list()`, [], /forbidden/);
  await rejects(c, asA, `select admin_resolve_item_type_review($1, 'other')`, [id], /forbidden/);
  await rejects(c, asA, `select admin_dismiss_item_type_review($1, null)`, [id], /forbidden/);
  await rejects(c, { role: "anon" }, `select admin_item_type_review_list()`, [], /permission denied/);
});

test("the queue table itself is closed to sellers", async () => {
  await queued("Mystery thing");
  await rejects(c, asA, `select * from item_type_review`, [], /permission denied/);
});
