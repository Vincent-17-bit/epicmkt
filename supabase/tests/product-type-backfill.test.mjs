import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createDatabase, connect, seedFixtures, sql, ids } from "./db.mjs";
import { planBackfill, runBackfill } from "../../scripts/product-type-backfill.mjs";

let c;
before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_test_type_backfill" }));
  await seedFixtures(c);
  await sql(c, `insert into product_types (id, slug, name, spec_rows) values ('bread', 'bread', 'Bread', '[]'::jsonb) on conflict (id) do nothing`);
  await sql(c, `insert into product_types (id, slug, name, spec_rows) values
    ('laundry-by-item', 'laundry-by-item', 'Laundry by item (shirt, trousers, dress, suit)', '[]'::jsonb),
    ('clothing', 'clothing', 'Clothing (dress, top, skirt, trousers, shirt)', '[]'::jsonb) on conflict (id) do nothing`);
  await sql(c, `insert into product_types (id, slug, name, spec_rows) values
    ('gadget', 'gadget', 'Gadget', '[{"key":"warranty","label":"Warranty","level":"required","input":"text"}]'::jsonb) on conflict (id) do nothing`);
});
after(async () => { await c.end(); });
beforeEach(async () => { await sql(c, `delete from item_type_review; delete from flash_sales; delete from item_history; delete from items`); });

const add = async (name, { live = false, type = null } = {}) => {
  const id = randomUUID();
  await sql(c, `insert into items (id, business_id, name, price, draft, visible, product_type_id) values ($1, $2, $3, 100, $4, $5, $6)`, [id, ids.bizA, name, !live, live, type]);
  if (live) await sql(c, `update items set spec_gate_exempt = true where id = $1`, [id]);
  return id;
};
const typeOf = (id) => sql(c, `select product_type_id as t from items where id = $1`, [id]).then((r) => r[0].t);
const queue = () => sql(c, `select item_id, reason, status from item_type_review order by item_name`);

test("the plan sets a type only when the name maps to one type; everything else is queued with a reason", () => {
  const types = [
    { id: "bread", name: "Bread", categoryIds: [] },
    { id: "clothing", name: "Clothing (dress, top, skirt, trousers, shirt)", categoryIds: [] },
    { id: "laundry-by-item", name: "Laundry by item (shirt, trousers, dress, suit)", categoryIds: [] },
    { id: "other", name: "Other", categoryIds: [] }
  ];
  const plan = planBackfill([
    { id: "1", name: "Bread 400g" }, { id: "2", name: "Mystery thing" }, { id: "3", name: "Shirt" }, { id: "4", name: "Bread", productTypeId: "bread" }
  ], types);
  assert.deepEqual(plan.set.map((p) => [p.itemId, p.typeId]), [["1", "bread"]]);
  assert.deepEqual(plan.queue.map((p) => [p.itemId, p.reason]), [["2", "no_match"], ["3", "several_match"]]);
});

test("dry run is the default: it reports and changes nothing", async () => {
  const a = await add("Bread 400g");
  const b = await add("Mystery thing");
  const r = await runBackfill(c);
  assert.equal(r.applied, false);
  assert.deepEqual({ set: r.set, queued: r.queued }, { set: 1, queued: 1 });
  assert.equal(await typeOf(a), null);
  assert.equal(await typeOf(b), null);
  assert.equal((await queue()).length, 0);
});

test("--apply sets the clear ones, queues the rest for an admin, and leaves typed items alone", async () => {
  const bread = await add("Bread 400g");
  const mystery = await add("Mystery thing");
  const shirt = await add("Shirt");
  const typed = await add("Bread loaf", { type: "other" });
  const r = await runBackfill(c, { apply: true });
  assert.equal(r.applied, true);
  assert.equal(await typeOf(bread), "bread");
  assert.equal(await typeOf(mystery), null);
  assert.equal(await typeOf(typed), "other", "an item that has a type is never touched, not even Other");
  assert.deepEqual((await queue()).map((q) => [q.item_id, q.reason, q.status]).sort(), [[mystery, "no_match", "pending"], [shirt, "several_match", "pending"]].sort());
});

test("a live item whose clear type would need details it lacks is not changed: it is queued as needs_details", async () => {
  const id = await add("Gadget", { live: true });
  const r = await runBackfill(c, { apply: true });
  assert.equal(await typeOf(id), null, "still untyped and still live");
  assert.deepEqual((await queue()).map((q) => [q.item_id, q.reason]), [[id, "needs_details"]]);
  assert.equal(r.blocked, 1);
  assert.equal((await sql(c, `select visible from items where id = $1`, [id]))[0].visible, true);
});

test("running it again changes nothing: no new type, no second queue row, and a resolved review is not reopened", async () => {
  await add("Bread 400g");
  const mystery = await add("Mystery thing");
  await runBackfill(c, { apply: true });
  await sql(c, `update item_type_review set status = 'dismissed', resolved_at = now() where item_id = $1`, [mystery]);
  const again = await runBackfill(c, { apply: true });
  assert.equal(again.set, 0);
  assert.equal(again.queued, 0);
  const q = await queue();
  assert.equal(q.length, 1);
  assert.equal(q[0].status, "dismissed");
});

test("the review queue is closed to visitors and sellers", async () => {
  for (const role of ["anon", "authenticated"]) {
    await c.query("begin");
    await c.query(`set local role ${role}`);
    await assert.rejects(c.query(`select * from item_type_review`), /permission denied/);
    await c.query("rollback");
  }
});
