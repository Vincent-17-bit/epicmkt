import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, connect, sql } from "./db.mjs";

let c;
let itemA;
let itemB;

const SEARCH = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";

before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_image_feedback" }));
  await sql(c, `insert into categories (id, name, grp, tier, sort) values ('barber', 'Barber', 'Services', 'A', 1) on conflict do nothing`);
  await sql(c, `insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000fff2', 'feedback@test') on conflict do nothing`);
  const biz = (await sql(c, `insert into businesses (id, seller_id, user_id, slug, name, category_id, plan_key, status, phone, paid_until)
    values (gen_random_uuid(), 'ESFEED', '00000000-0000-0000-0000-00000000fff2', 'feed-x', 'Feed Mall', 'barber', 'standard', 'live', '+254713000002', now() + interval '60 days') returning id`))[0].id;
  itemA = (await sql(c, `insert into items (business_id, name, price, visible, draft) values ($1, 'Feed Tee', 100, true, false) returning id`, [biz]))[0].id;
  itemB = (await sql(c, `insert into items (business_id, name, price, visible, draft) values ($1, 'Feed Mug', 100, true, false) returning id`, [biz]))[0].id;
});
after(async () => {
  await c.end();
});
beforeEach(async () => {
  await sql(c, `delete from image_search_feedback`);
});

const as = async (role, text, params = []) => {
  await c.query("begin");
  try {
    await c.query(`set local role ${role}`);
    const res = await c.query(text, params);
    await c.query("commit");
    return res.rows;
  } catch (error) {
    await c.query("rollback");
    throw error;
  }
};

const record = async (search, event, rank, layout, item) =>
  (await as("anon", `select record_image_search_event($1, $2, $3, $4, $5) as ok`, [search, event, rank, layout, item]))[0].ok;

test("anon can record one shown event and then opens for a search", async () => {
  assert.equal(await record(SEARCH, "shown", 1, "best", itemA), true);
  assert.equal(await record(SEARCH, "open", 2, "best", itemB), true);
  assert.equal((await sql(c, `select count(*)::int as n from image_search_feedback`))[0].n, 2);
});

test("a second shown event, an open before shown, and a shown that is not first are refused", async () => {
  assert.equal(await record(OTHER, "open", 1, "best", itemA), false);
  assert.equal(await record(OTHER, "shown", 2, "best", itemA), false);
  assert.equal(await record(SEARCH, "shown", 1, "closest", itemA), true);
  assert.equal(await record(SEARCH, "shown", 1, "closest", itemA), false);
});

test("bad input is refused without an error", async () => {
  await record(SEARCH, "shown", 1, "best", itemA);
  assert.equal(await record(SEARCH, "click", 1, "best", itemA), false);
  assert.equal(await record(SEARCH, "open", 1, "grid", itemA), false);
  assert.equal(await record(SEARCH, "open", 0, "best", itemA), false);
  assert.equal(await record(SEARCH, "open", 201, "best", itemA), false);
  assert.equal(await record(SEARCH, "open", 1, "best", "99999999-0000-0000-0000-000000000001"), false);
  assert.equal(await record(null, "open", 1, "best", itemA), false);
  assert.equal(await record(SEARCH, "open", 1, "best", null), false);
  assert.equal((await sql(c, `select count(*)::int as n from image_search_feedback`))[0].n, 1);
});

test("a search stops accepting events after 25", async () => {
  await record(SEARCH, "shown", 1, "chips", itemA);
  let accepted = 1;
  for (let i = 0; i < 40; i += 1) if (await record(SEARCH, "open", (i % 5) + 1, "chips", itemB)) accepted += 1;
  assert.equal(accepted, 25);
});

test("anon cannot read the table or call the service functions", async () => {
  await assert.rejects(as("anon", `select * from image_search_feedback`), /permission denied/);
  await assert.rejects(as("anon", `select image_search_report(30)`), /permission denied/);
  await assert.rejects(as("anon", `select * from image_search_weak_first(30, 1, 10)`), /permission denied/);
  await assert.rejects(as("anon", `select prune_image_search_feedback()`), /permission denied/);
  await assert.rejects(as("authenticated", `select image_search_report(30)`), /permission denied/);
});

test("the table stores no photo, user, address or embedding", async () => {
  const cols = (await sql(c, `select column_name from information_schema.columns where table_schema = 'public' and table_name = 'image_search_feedback' order by column_name`)).map((r) => r.column_name);
  assert.deepEqual(cols, ["created_at", "event", "id", "item_id", "layout", "rank", "search_id"]);
});

test("the report gives hit rates and opens by rank", async () => {
  const s = ["a", "b", "c", "d"].map((x, i) => `${i + 1}0000000-0000-0000-0000-00000000000${i + 1}`);
  for (const id of s) await record(id, "shown", 1, "best", itemA);
  await record(s[0], "open", 1, "best", itemA);
  await record(s[1], "open", 3, "best", itemB);
  await record(s[2], "open", 7, "best", itemB);
  const report = (await as("service_role", `select image_search_report(30) as r`))[0].r;
  assert.equal(report.searches, 4);
  assert.equal(report.searches_with_open, 3);
  assert.equal(Number(report.top1_rate), 0.3333);
  assert.equal(Number(report.top5_rate), 0.6667);
  assert.deepEqual(report.opens_by_rank.map((r) => [r.rank, r.opens]), [[1, 1], [3, 1], [7, 1]]);
});

test("weak_first lists the products least opened when shown first", async () => {
  const ids = Array.from({ length: 6 }, (_, i) => `3000000${i}-0000-0000-0000-000000000000`);
  for (const id of ids) await record(id, "shown", 1, "best", itemA);
  for (const id of ids.slice(0, 5)) await record(id, "open", 1, "best", itemA);
  const ids2 = Array.from({ length: 6 }, (_, i) => `4000000${i}-0000-0000-0000-000000000000`);
  for (const id of ids2) await record(id, "shown", 1, "best", itemB);
  const rows = await as("service_role", `select * from image_search_weak_first(30, 5, 10)`);
  assert.deepEqual(rows.map((r) => [r.name, Number(r.shown_first), Number(r.opened)]), [["Feed Mug", 6, 0], ["Feed Tee", 6, 5]]);
  assert.equal((await as("service_role", `select * from image_search_weak_first(30, 7, 10)`)).length, 0);
});

test("prune removes rows older than 90 days and keeps newer ones", async () => {
  await record(SEARCH, "shown", 1, "best", itemA);
  await record(SEARCH, "open", 1, "best", itemA);
  await sql(c, `update image_search_feedback set created_at = now() - interval '91 days' where event = 'shown'`);
  assert.equal((await as("service_role", `select prune_image_search_feedback() as n`))[0].n, 1);
  assert.equal((await sql(c, `select count(*)::int as n from image_search_feedback`))[0].n, 1);
});
