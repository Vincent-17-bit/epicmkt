import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createDatabase, connect, sql } from "./db.mjs";
import { ALL_TYPES, MEASURED_OVERRIDES, MEASURED_STEPS } from "../../scripts/seeds/index.mjs";

let c;
const file = readFileSync(new URL("../migrations/0170_measured_by_time_and_distance.sql", import.meta.url), "utf8");
const ids = [...Object.keys(MEASURED_OVERRIDES), ...Object.keys(MEASURED_STEPS)];

before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_measured_types" }));
  await c.query(file);
});
after(async () => { await c.end(); });

test("each type is measured with the unit, minimum and step the seed states", async () => {
  const rows = await sql(c, `select id, quantity_mode, extras from product_types where id = any($1)`, [ids]);
  assert.ok(rows.length > 0);
  for (const id of ids) {
    const r = rows.find((x) => x.id === id);
    if (!r) continue;
    const t = ALL_TYPES.find((x) => x.id === id);
    assert.equal(r.quantity_mode, "measure", id);
    for (const k of ["measureUnit", "measureMin", "measureStep"]) assert.equal(r.extras[k], t.extras[k], `${id} ${k}`);
  }
});

test("running it again changes nothing and an admin's step is kept", async () => {
  await c.query(`update product_types set extras = extras || '{"measureStep": 2}'::jsonb where id = 'meat-by-weight'`);
  const before = await sql(c, `select id, quantity_mode, extras from product_types where id = any($1) order by id`, [ids]);
  await c.query(file);
  const after = await sql(c, `select id, quantity_mode, extras from product_types where id = any($1) order by id`, [ids]);
  assert.deepEqual(after, before);
  assert.equal(after.find((r) => r.id === "meat-by-weight").extras.measureStep, 2);
});
