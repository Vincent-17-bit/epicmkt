import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createDatabase, connect, seedFixtures, tx, sql, ids, asA } from "./db.mjs";

let c;
let farType;
const SAME = "motorbike-parts-gear";
const FAMILY = "motorbike-sale";
const SAME_DEPARTMENT_OTHER_CATEGORY = "car-detailing";
const SHOPS = {};
const DAY = "(now() at time zone 'UTC')::date - 1";

before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_also_viewed" }));
  await seedFixtures(c);
  await sql(c, `update businesses set paid_until = now() + interval '30 days'`);
  for (const key of ["C", "D"]) {
    const user = randomUUID();
    const biz = randomUUID();
    await sql(c, `insert into auth.users (id, email) values ('${user}', '${key}@test')`);
    await sql(c, `insert into businesses (id, seller_id, user_id, slug, name, category_id, plan_key, status, phone, paid_until)
      values ('${biz}', 'ES2000${key.charCodeAt(0)}', '${user}', 'shop-${key.toLowerCase()}', 'Shop ${key}', 'barber', 'standard', 'live', '+2547${key.charCodeAt(0)}345678', now() + interval '30 days')`);
    SHOPS[key] = biz;
  }
  SHOPS.A = ids.bizA;
  SHOPS.B = ids.bizB;
  farType = (await sql(c, `select id from product_types where department_id <> 'auto-parts' limit 1`))[0].id;
});
after(async () => { await c.end(); });
beforeEach(async () => {
  await sql(c, `delete from business_events; delete from item_view_daily; delete from item_co_view_daily; delete from items`);
});

const item = async (shop, type, name = "Thing") => {
  const id = randomUUID();
  await sql(c, `set session_replication_role = replica`);
  await sql(c, `insert into items (id, business_id, name, product_type_id, department_id, visible, draft)
    select '${id}', '${SHOPS[shop]}', '${name}', '${type}', department_id, true, false from product_types where id = '${type}'`);
  await sql(c, `set session_replication_role = origin`);
  return id;
};
const visit = async (visitor, itemIds, day = DAY) => {
  for (const [n, itemId] of itemIds.entries()) {
    await sql(c, `insert into business_events (business_id, item_id, type, client_hash, bucket, created_at)
      select business_id, id, 'view', '${visitor}', ${n}, (${day})::timestamp at time zone 'UTC' + interval '10 hours' from items where id = '${itemId}'`);
  }
};
const crowd = async (prefix, from, count, itemIds) => {
  for (let i = from; i < from + count; i += 1) await visit(`${prefix}${i}`, itemIds);
};
const refresh = () => sql(c, `select refresh_item_co_views((${DAY}))`);
const also = async (itemId, role = "anon") =>
  tx(c, { role }, async () => (await c.query(`select item_id, score from item_also_viewed($1, 24)`, [itemId])).rows);

test("a pair needs at least 5 shared visitors and 20 visitors on each item", async () => {
  const x = await item("A", SAME);
  const y = await item("B", SAME);
  const z = await item("B", SAME);
  await crowd("p", 0, 25, [x, y]);
  await crowd("q", 0, 25, [x]);
  await crowd("r", 0, 4, [x, z]);
  await crowd("s", 0, 30, [z]);
  await refresh();
  assert.deepEqual((await also(x)).map((r) => r.item_id), [y]);
});

test("an item with fewer than 20 visitors returns nothing", async () => {
  const x = await item("A", SAME);
  const y = await item("B", SAME);
  await crowd("p", 0, 10, [x, y]);
  await refresh();
  assert.deepEqual(await also(x), []);
});

test("cosine overlap, not popularity: a narrow match beats a huge popular item", async () => {
  const x = await item("A", SAME);
  const narrow = await item("B", SAME);
  const popular = await item("C", SAME);
  await crowd("a", 0, 30, [x, narrow]);
  await crowd("b", 0, 30, [x, popular]);
  await crowd("c", 0, 500, [popular]);
  await refresh();
  const rows = await also(x);
  assert.deepEqual(rows.map((r) => r.item_id), [narrow, popular]);
  assert.ok(rows[0].score > rows[1].score);
});

test("only the same product type or the same department and category: a different department never shows", async () => {
  const x = await item("A", SAME);
  const family = await item("B", FAMILY);
  const otherCategory = await item("B", SAME_DEPARTMENT_OTHER_CATEGORY);
  const far = await item("C", farType);
  for (const other of [family, otherCategory, far]) await crowd(`m${other.slice(0, 4)}`, 0, 30, [x, other]);
  await refresh();
  assert.deepEqual((await also(x)).map((r) => r.item_id), [family]);
});

test("never the same shop, and a pair inside one shop is not stored", async () => {
  const x = await item("A", SAME);
  const sameShop = await item("A", SAME);
  const other = await item("B", SAME);
  await crowd("a", 0, 30, [x, sameShop, other]);
  await refresh();
  assert.deepEqual((await also(x)).map((r) => r.item_id), [other]);
  const [{ n }] = await sql(c, `select count(*)::int as n from item_co_view_daily where item_a in ('${x}', '${sameShop}') and item_b in ('${x}', '${sameShop}')`);
  assert.equal(n, 0);
});

test("at most 2 items per shop", async () => {
  const x = await item("A", SAME);
  const others = [await item("B", SAME), await item("B", SAME), await item("B", SAME), await item("C", SAME)];
  await crowd("a", 0, 30, [x, ...others]);
  await refresh();
  const shown = (await also(x)).map((r) => r.item_id);
  assert.equal(shown.length, 3);
  assert.equal(shown.filter((id) => others.slice(0, 3).includes(id)).length, 2);
  assert.ok(shown.includes(others[3]));
});

test("an item that is not listed now is hidden, even if it has history", async () => {
  const x = await item("A", SAME);
  const y = await item("B", SAME);
  const hidden = await item("B", SAME);
  await crowd("a", 0, 30, [x, y, hidden]);
  await refresh();
  await sql(c, `update items set draft = true where id = '${hidden}'`);
  assert.deepEqual((await also(x)).map((r) => r.item_id), [y]);
});

test("a visitor who opens more than 10 items is a crawler and counts nowhere", async () => {
  const x = await item("A", SAME);
  const y = await item("B", SAME);
  const filler = [];
  for (let i = 0; i < 10; i += 1) filler.push(await item("C", farType));
  await crowd("a", 0, 25, [x, y]);
  await visit("bot", [x, y, ...filler]);
  await refresh();
  const [{ n }] = await sql(c, `select coalesce(sum(visitors), 0)::int as n from item_view_daily where item_id = '${x}'`);
  assert.equal(n, 25);
});

test("running the refresh again gives the same numbers, and old days are dropped", async () => {
  const x = await item("A", SAME);
  const y = await item("B", SAME);
  await crowd("a", 0, 25, [x, y]);
  await sql(c, `insert into item_view_daily (day, item_id, visitors) values ((${DAY}) - 100, '${x}', 7)`);
  await refresh();
  await refresh();
  const rows = await sql(c, `select day::text, item_id, visitors from item_view_daily where item_id = '${x}'`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].visitors, 25);
  const [{ n }] = await sql(c, `select count(*)::int as n from item_co_view_daily`);
  assert.equal(n, 1);
});

test("an item without a product type, or an unknown item, returns nothing", async () => {
  const bare = randomUUID();
  await sql(c, `insert into items (id, business_id, name) values ('${bare}', '${SHOPS.A}', 'Bare')`);
  assert.deepEqual(await also(bare), []);
  assert.deepEqual(await also(randomUUID()), []);
});

test("visitors and anon can read the answer but not the tables or the refresh", async () => {
  const x = await item("A", SAME);
  assert.deepEqual(await also(x, "authenticated"), []);
  await assert.rejects(tx(c, { role: "anon" }, () => c.query(`select * from item_co_view_daily`)), /permission denied/);
  await assert.rejects(tx(c, { role: "anon" }, () => c.query(`select * from item_view_daily`)), /permission denied/);
  await assert.rejects(tx(c, { role: "anon" }, () => c.query(`select refresh_item_co_views()`)), /permission denied/);
});
