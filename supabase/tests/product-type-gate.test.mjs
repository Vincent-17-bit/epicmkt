import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createDatabase, connect, seedFixtures, tx, sql, rejects, ids, asA, asB } from "./db.mjs";

// 0189: a live item must have a product type. Drafts may stay untyped. New items were already refused without one by 0141.
let c;
before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_test_type_gate" }));
  await seedFixtures(c);
  await sql(c, `update plans set items_limit = 50 where category_id = 'barber'`);
});
after(async () => { await c.end(); });
beforeEach(async () => {
  await sql(c, `delete from flash_sales; delete from item_history; delete from items`);
  await sql(c, `update businesses set status = 'live', paid_until = now() + interval '30 days'`);
});

const as = (who, text, params) => tx(c, who, (k) => sql(k, text, params), { commit: true });
const draft = async (typeId = null) => {
  const id = randomUUID();
  await sql(c, `insert into items (id, business_id, name, price, draft, visible, product_type_id) values ($1, $2, 'Thing', 100, true, false, $3)`, [id, ids.bizA, typeId]);
  return id;
};
// A live item that predates the rule: live, untyped, grandfathered. The gate is switched off only to set the fixture up.
const legacyLive = async () => {
  const id = await draft();
  await sql(c, `alter table items disable trigger items_spec_gate`);
  await sql(c, `update items set draft = false, visible = true, spec_gate_exempt = true where id = $1`, [id]);
  await sql(c, `alter table items enable trigger items_spec_gate`);
  return id;
};
const row = (id) => sql(c, `select draft, visible, product_type_id as type from items where id = $1`, [id]).then((r) => r[0]);
const goLive = (id) => sql(c, `update items set draft = false, visible = true where id = $1`, [id]);
const refusal = async (fn) => {
  try { await fn(); } catch (e) { return e; }
  assert.fail("expected the gate to refuse");
};

test("a draft may stay untyped, and may be edited without a type", async () => {
  const id = await draft();
  await sql(c, `update items set name = 'Renamed', price = 250 where id = $1`, [id]);
  assert.deepEqual(await row(id), { draft: true, visible: false, type: null });
});

test("an untyped draft cannot go live: publish_blocked with the code product_type_required", async () => {
  const id = await draft();
  const e = await refusal(() => goLive(id));
  assert.match(e.message, /publish_blocked/);
  assert.equal(e.hint, "product_type_required");
  const blockers = JSON.parse(e.detail);
  assert.deepEqual(blockers.find((b) => b.key === "productTypeId"), { key: "productTypeId", label: "Product type", level: "required", code: "product_type_required", message: "Choose a product type" });
  assert.equal((await row(id)).draft, true, "it stayed a draft");
});

test("a draft typed Other (the explicit none-of-these type) goes live", async () => {
  for (const t of ["other"]) {
    const id = await draft(t);
    await goLive(id);
    assert.equal((await row(id)).visible, true, t);
  }
});

test("a live item cannot lose its type", async () => {
  const id = await draft("other");
  await goLive(id);
  const e = await refusal(() => sql(c, `update items set product_type_id = null where id = $1`, [id]));
  assert.equal(e.hint, "product_type_required");
  assert.equal((await row(id)).type, "other");
});

test("a blank type is no type", async () => {
  const id = await draft();
  const e = await refusal(() => sql(c, `update items set product_type_id = '   ', draft = false, visible = true where id = $1`, [id]));
  assert.ok(/product_type_required|unknown_product_type|publish_blocked/.test(`${e.message} ${e.hint ?? ""}`));
});

test("an item that was live before the rule keeps working: hide it, show it again, change its price", async () => {
  const id = await legacyLive();
  await sql(c, `update items set visible = false where id = $1`, [id]);
  await sql(c, `update items set visible = true where id = $1`, [id]);
  await sql(c, `update items set price = 999 where id = $1`, [id]);
  assert.deepEqual(await row(id), { draft: false, visible: true, type: null });
});

test("...and may be edited in other ways too (0141: old untyped items stay editable); giving it a type is always allowed", async () => {
  const id = await legacyLive();
  await sql(c, `update items set brand = 'Acme' where id = $1`, [id]);
  await sql(c, `update items set product_type_id = 'other' where id = $1`, [id]);
  assert.equal((await row(id)).type, "other");
  const e = await refusal(() => sql(c, `update items set product_type_id = null where id = $1`, [id]));
  assert.equal(e.hint, "product_type_required", "but once typed it cannot lose it again");
});

test("bulk Show with skipBlocked shows the typed items and reports the untyped one as blocked, with the code", async () => {
  const typed = await draft("other");
  const untyped = await draft();
  const r = await as(asA, `select seller_bulk_items('show', $1::uuid[], '{"skipBlocked": true}'::jsonb) as r`, [[typed, untyped]]).then((x) => x[0].r);
  assert.equal((await row(typed)).visible, true);
  assert.equal((await row(untyped)).visible, false);
  assert.equal(r.blocked.length, 1);
  assert.equal(r.blocked[0].id, untyped);
  assert.ok(r.blocked[0].blockers.some((b) => b.code === "product_type_required"), "the blocker carries the code");
});

test("Show without skipBlocked refuses the whole call with publish_blocked", async () => {
  const untyped = await draft();
  await rejects(c, asA, `select seller_bulk_items('show', $1::uuid[])`, [[untyped]], /publish_blocked/);
});

test("the migration can run again without changing anything", async () => {
  const { readFileSync } = await import("node:fs");
  const file = new URL("../migrations/0186_live_needs_product_type.sql", import.meta.url);
  const id = await draft("other");
  await c.query(readFileSync(file, "utf8"));
  await c.query(readFileSync(file, "utf8"));
  await goLive(id);
  const e = await refusal(async () => { const u = await draft(); await goLive(u); });
  assert.equal(e.hint, "product_type_required");
});
