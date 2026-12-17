import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { deliveryInfo } from "../../shared/src/delivery.js";
import { createDatabase, connect, seedFixtures, tx, sql, rejects, ids, asA, asB } from "./db.mjs";

let c;
before(async () => { c = await connect(await createDatabase({ database: "epicmkt_delivery" })); await seedFixtures(c); });
after(async () => { await c.end(); });
beforeEach(async () => {
  await sql(c, `update businesses set delivers = null`);
  await sql(c, `update businesses set status = 'live', paid_until = now() + interval '30 days'`);
});
const set = (offers, who = asA) => tx(c, who, (k) => sql(k, `select seller_set_delivery($1::boolean) as r`, [offers]), { commit: true }).then((r) => r[0].r);
const pub = async (id) => (await sql(c, `select delivery from public_businesses where id = $1`, [id]))[0]?.delivery;

// The public object also carries the shop's home country (0203), which the shipping line needs; the fixtures are Kenyan shops.
test("a shop that has not answered publishes no delivery, and the shared reader agrees", async () => {
  assert.deepEqual(await pub(ids.bizA), { offers: false, country: "KE" });
  assert.equal(deliveryInfo({ delivery: await pub(ids.bizA) }).offers, false);
});

test("a shop says it delivers or not, and the public object carries only that", async () => {
  assert.deepEqual(await set(true), { offers: true, country: "KE" });
  assert.deepEqual(await pub(ids.bizA), { offers: true, country: "KE" });
  assert.deepEqual(deliveryInfo({ delivery: await pub(ids.bizA) }), { offers: true });
  assert.deepEqual(await set(false), { offers: false, country: "KE" });
  assert.deepEqual(await pub(ids.bizA), { offers: false, country: "KE" });
});

test("the cost columns, the bands table and the old setters are gone", async () => {
  const cols = await sql(c, `select column_name from information_schema.columns where table_schema = 'public' and table_name = 'businesses' and column_name in ('delivery_fee', 'delivery_radius_km', 'delivery_min_order', 'delivery_notes')`);
  assert.equal(cols.length, 0);
  assert.equal((await sql(c, `select to_regclass('public.business_delivery_bands') as t`))[0].t, null);
  const fns = await sql(c, `select proname from pg_proc where proname in ('seller_set_delivery_bands', 'seller_delivery_bands')`);
  assert.equal(fns.length, 0);
  await rejects(c, asA, `select seller_set_delivery(true, 100)`, [], /does not exist/);
});

test("a missing answer is refused and nothing is saved", async () => {
  await rejects(c, asA, `select seller_set_delivery(null::boolean)`, [], /invalid_offers/);
  assert.deepEqual(await pub(ids.bizA), { offers: false, country: "KE" });
});

test("a shop sets only its own, and anonymous callers cannot set anything", async () => {
  await set(true, asA);
  assert.deepEqual(await pub(ids.bizB), { offers: false, country: "KE" });
  await rejects(c, { role: "anon" }, `select seller_set_delivery(true)`, [], /permission denied|not_a_seller|42501/);
});

test("the setting is audited", async () => {
  await set(true);
  assert.ok((await sql(c, `select 1 from audit_log where action = 'delivery_updated'`)).length >= 1);
});

test("an item keeps only its mode: pickup only or delivered; any extra is refused", async () => {
  const item = (await sql(c, `insert into items (business_id, name, price, price_type) values ($1, 'Chocolate cake', 1800, 'fixed') returning id`, [ids.bizA]))[0].id;
  const put = (value) => tx(c, asA, (k) => sql(k, `update items set delivery = $2::jsonb where id = $1`, [item, JSON.stringify(value)]), { commit: true });
  await put({ mode: "none" });
  await put({ mode: "custom" });
  for (const bad of [{ mode: "custom", fee: 100 }, { mode: "none", notes: "x" }, { mode: "custom", pickup: true }, { mode: "other" }]) {
    await assert.rejects(put(bad), /items_delivery_valid/);
  }
});
