import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, connect, seedFixtures, tx, sql, rejects, asA, asAdmin, ids } from "./db.mjs";
import { MEASURE_UNITS, PRICE_RULES } from "../../shared/src/index.js";

let c;
const axis = { key: "grain", label: "Grain", display: "button" };
const type = (over = {}) => ({ name: "Dry goods", quantityMode: "measure", axes: [axis], ...over });
const ex = (over = {}) => ({ measureUnit: "kg", measureMin: 0.5, measureStep: 0.5, priceRule: "per-job", ...over });

before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_type_measure" }));
  await seedFixtures(c);
  await sql(c, `update public.admins set role = 'owner', email = 'admin@test' where user_id = '${ids.admin}'`);
});
after(async () => { await c?.end(); });

const save = (id, t, who = asAdmin) => tx(c, who, async (k) => (await k.query(`select admin_save_product_type($1, $2::jsonb) as r`, [id, JSON.stringify(t)])).rows[0].r, { commit: true });
const fails = (id, t, pattern, who = asAdmin) => rejects(c, who, `select admin_save_product_type($1, $2::jsonb)`, [id, JSON.stringify(t)], pattern);
const stored = async (id) => (await sql(c, `select quantity_mode, extras from product_types where id = $1`, [id]))[0];

test("unit, minimum, step and price rule are stored and listed; other extras are untouched", async () => {
  await sql(c, `insert into product_types (id, slug, name, kind, quantity_mode, axes, extras) values ('loose-test', 'loose-test', 'Loose', 'good', 'measure', '[]', '{"tiers":{"mode":"whole"},"open":["grain"]}')`);
  const r = await save("loose-test", type({ name: "Loose", extras: ex() }));
  assert.deepEqual(r.extras, ex());
  const row = await stored("loose-test");
  assert.deepEqual(row.extras, { ...ex(), tiers: { mode: "whole" }, open: ["grain"] });
  const listed = (await tx(c, asAdmin, async (k) => (await k.query(`select admin_product_types_list() as r`)).rows[0].r)).types.find((t) => t.id === "loose-test");
  assert.deepEqual(listed.extras, ex());
});

test("a save without extras keeps the stored ones; an empty extras clears the four", async () => {
  await save("loose-test", type({ name: "Loose" }));
  assert.deepEqual((await stored("loose-test")).extras.measureUnit, "kg");
  await save("loose-test", type({ name: "Loose", quantityMode: "units", extras: {} }));
  const row = await stored("loose-test");
  assert.equal(row.extras.measureUnit, undefined);
  assert.equal(row.extras.priceRule, undefined);
  assert.deepEqual(row.extras.tiers, { mode: "whole" });
});

test("every allowed unit and price rule is accepted", async () => {
  for (const measureUnit of MEASURE_UNITS) await save("loose-test", type({ name: "Loose", extras: ex({ measureUnit }) }));
  for (const priceRule of PRICE_RULES) await save("loose-test", type({ name: "Loose", extras: ex({ priceRule }) }));
});

test("bad settings are refused with a reason", async () => {
  await fails("loose-test", type({ name: "Loose", extras: ex({ measureUnit: "bucket" }) }), /invalid_measure_unit/);
  await fails("loose-test", type({ name: "Loose", extras: ex({ measureMin: 0 }) }), /invalid_measure_step/);
  await fails("loose-test", type({ name: "Loose", extras: ex({ measureStep: 0.4, measureMin: 1 }) }), /invalid_measure_step/);
  await fails("loose-test", type({ name: "Loose", extras: ex({ measureMin: "1" }) }), /invalid_measure_step/);
  await fails("loose-test", type({ name: "Loose", extras: ex({ priceRule: "per-moon" }) }), /invalid_price_rule/);
  await fails("loose-test", type({ name: "Loose", extras: [] }), /invalid_extras/);
});

test("only the owner can change them", async () => {
  await fails("loose-test", type({ name: "Loose", extras: ex() }), /forbidden/, asA);
});

test("the change is audited with before and after", async () => {
  await save("loose-test", type({ name: "Loose", extras: ex({ measureStep: 0.25, measureMin: 0.25 }) }));
  const row = (await sql(c, `select before as old_value, after as new_value from audit_log where target_id = 'loose-test' and action = 'product_type.update' order by created_at desc limit 1`))[0];
  assert.equal(row.new_value.extras.measureStep, 0.25);
  assert.ok(row.old_value.extras);
});
