import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createDatabase, connect, seedFixtures, tx, sql, ids, asA } from "./db.mjs";

let c;
const hot = "00000000-0000-0000-0000-0000000000a1";
const cold = "00000000-0000-0000-0000-0000000000a2";
const other = "00000000-0000-0000-0000-0000000000b1";

before(async () => {
  c = await connect(await createDatabase());
  await seedFixtures(c);
  await sql(c, `
    update businesses set paid_until = now() + interval '30 days';
    insert into items (id, business_id, name, price, price_type) values
      ('${hot}', '${ids.bizA}', 'Hot', 100, 'fixed'), ('${cold}', '${ids.bizA}', 'Cold', 100, 'fixed'), ('${other}', '${ids.bizB}', 'Other', 100, 'fixed');
    insert into business_event_daily (business_id, day, type, item_id, n) values
      ('${ids.bizA}', current_date, 'view', '${hot}', 5),
      ('${ids.bizA}', current_date - 3, 'view', '${hot}', 7),
      ('${ids.bizA}', current_date - 200, 'view', '${cold}', 90),
      ('${ids.bizA}', current_date, 'call', '${hot}', 40),
      ('${ids.bizA}', current_date, 'view', null, 11),
      ('${ids.bizB}', current_date, 'view', '${other}', 3);
  `);
});
after(async () => { await c.end(); });

const views = (who, biz) => tx(c, who, async (k) => sql(k, `select item_id, views from public_item_views($1) order by views desc`, [biz]));

test("sums the last 90 days of views per item, for that shop only", async () => {
  const rows = await views(asA, ids.bizA);
  assert.deepEqual(rows.map((r) => [r.item_id, r.views]), [[hot, 12]]);
});

test("ignores other event types, shop-wide views and old days", async () => {
  const rows = await views(asA, ids.bizA);
  assert.equal(rows.some((r) => r.item_id === cold), false);
  assert.equal(rows.some((r) => r.item_id === null), false);
});

test("anyone can read it, and another shop's items never leak in", async () => {
  const anon = await views({}, ids.bizB);
  assert.deepEqual(anon.map((r) => [r.item_id, r.views]), [[other, 3]]);
});

test("the daily rollup itself stays closed to browsers", async () => {
  await assert.rejects(() => tx(c, {}, (k) => sql(k, `select * from business_event_daily`)), /permission denied/);
});

test("the migration can be re-run", async () => {
  const file = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "migrations", "0191_item_view_counts.sql"), "utf8");
  await sql(c, file);
  await sql(c, file);
  assert.equal((await views(asA, ids.bizA)).length, 1);
});
