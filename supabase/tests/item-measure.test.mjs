import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { asA, asB, connect, createDatabase, ids, rejects, seedFixtures, sql, tx } from "./db.mjs";

let c;
before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_item_measure" }));
  await seedFixtures(c);
  await sql(c, `update public.businesses set paid_until = now() + interval '30 days'`);
  await sql(c, `update plans set items_limit = 600 where category_id = 'barber'`);
  await sql(c, `insert into product_types (id, slug, name, kind, category_ids, restricted_to, quantity_mode, axes, spec_rows, active, extras)
    values ('test-beans', 'test-beans', 'Test beans', 'good', '{}', '{}', 'measure', '[]', '[]', true, '{"measureUnit":"kg","measureMin":0.5,"measureStep":0.5}')
    on conflict (id) do nothing`);
});
after(async () => c?.end());

const base = { name: "Beans", price_type: "fixed", price: "800", availability: "available", productTypeId: "test-beans" };
const save = (id, fields, who = asA) => tx(c, who, (k) => sql(k, `select seller_save_item($1::uuid, $2::jsonb) as id`, [id, JSON.stringify({ ...base, ...fields })]), { commit: true }).then((r) => r[0].id);
const fails = (id, fields, pattern, who = asA) => rejects(c, who, `select seller_save_item($1::uuid, $2::jsonb)`, [id, JSON.stringify({ ...base, ...fields })], pattern);
const row = (id) => sql(c, `select * from items where id = $1`, [id]).then((r) => r[0]);

test("an item without its own pair has null columns and reads the type", async () => {
  const id = await save(null, { unit: "kg" });
  const r = await row(id);
  assert.equal(r.measure_min, null);
  assert.equal(r.measure_step, null);
});

test("a seller sets and clears an own minimum and step", async () => {
  const id = await save(null, { unit: "kg", measureMin: 1, measureStep: 1 });
  let r = await row(id);
  assert.deepEqual([Number(r.measure_min), Number(r.measure_step)], [1, 1]);
  await save(id, { unit: "kg" });
  r = await row(id);
  assert.equal(Number(r.measure_min), 1);
  await save(id, { unit: "kg", measureMin: null, measureStep: null });
  r = await row(id);
  assert.equal(r.measure_min, null);
});

test("the pair is public", async () => {
  const id = await save(null, { unit: "kg", measureMin: 1.5, measureStep: 0.5 });
  await sql(c, `update items set visible = true, draft = false where id = $1`, [id]);
  const [p] = await sql(c, `select measure_min, measure_step from public_items where id = $1`, [id]);
  assert.deepEqual([Number(p.measure_min), Number(p.measure_step)], [1.5, 0.5]);
});

test("values that widen the type or break its steps are refused", async () => {
  await fails(null, { unit: "kg", measureMin: 0.25, measureStep: 0.25 }, /invalid_item_measure/);
  await fails(null, { unit: "kg", measureMin: 1, measureStep: 0.75 }, /invalid_item_measure/);
  await fails(null, { unit: "kg", measureMin: 1.2, measureStep: 0.5 }, /invalid_item_measure/);
  await fails(null, { unit: "kg", measureMin: 0.5, measureStep: 1 }, /check|invalid_item_measure/);
  await fails(null, { unit: "kg", measureMin: 1 }, /check|invalid_item_measure/);
  await fails(null, { unit: "kg", measureMin: "1", measureStep: 1 }, /invalid_item_measure/);
});

test("the table refuses a half pair and a step bigger than the minimum", async () => {
  const id = await save(null, { unit: "kg" });
  await assert.rejects(sql(c, `update items set measure_min = 1 where id = $1`, [id]), /items_measure_ck/);
  await assert.rejects(sql(c, `update items set measure_min = 1, measure_step = 2 where id = $1`, [id]), /items_measure_ck/);
});

test("an item of a type without a measure cannot carry one", async () => {
  await fails(null, { productTypeId: "other", unit: null, measureMin: 1, measureStep: 1 }, /invalid_item_measure/);
});

test("a measured type's unit cannot be typed, an old free-text unit stays until it changes", async () => {
  await fails(null, { unit: "Kilo" }, /unit_from_type/);
  const id = await save(null, { unit: "kg" });
  await sql(c, `alter table items disable trigger items_measure_guard`);
  await sql(c, `update items set unit = 'Kilo' where id = $1`, [id]);
  await sql(c, `alter table items enable trigger items_measure_guard`);
  await save(id, { unit: "Kilo", price: "900" });
  assert.equal((await row(id)).unit, "Kilo");
  await fails(id, { unit: "KGS" }, /unit_from_type/);
});

test("the seller's type list carries the measure of a measured type", async () => {
  const r = await tx(c, asA, (k) => sql(k, `select seller_product_types() as r`)).then((x) => x[0].r);
  const t = r.types.find((x) => x.id === "test-beans");
  assert.deepEqual(t.measure, { unit: "kg", min: 0.5, step: 0.5 });
  assert.equal(r.types.find((x) => x.id === "other").measure, undefined);
});
