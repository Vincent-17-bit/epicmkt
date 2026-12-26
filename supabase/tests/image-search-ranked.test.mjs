import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, connect, sql } from "./db.mjs";

let c;
const MODEL = "m:fp32";
const ids = {};

const vec = (parts) => {
  const v = new Array(512).fill(0);
  for (const [k, x] of Object.entries(parts)) v[Number(k)] = x;
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  return `[${v.map((x) => x / norm).join(",")}]`;
};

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

before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_ranked" }));
  await sql(c, `insert into categories (id, name, grp, tier, sort) values ('rk-shop', 'Shop', 'Retail', 'A', 1) on conflict do nothing`);
  await sql(c, `insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000fff73', 'rk@test') on conflict do nothing`);
  const biz = (await sql(c, `insert into businesses (id, seller_id, user_id, slug, name, category_id, plan_key, status, phone, paid_until)
    values (gen_random_uuid(), 'ESRK01', '00000000-0000-0000-0000-0000000fff73', 'rk-01', 'RK Mall', 'rk-shop', 'standard', 'live', '+254713000173', now() + interval '60 days') returning id`))[0].id;
  const item = async (name) => (await sql(c, `insert into items (business_id, name, price, visible, draft) values ($1, $2, 100, true, false) returning id`, [biz, name]))[0].id;
  ids.a = await item("Alpha");
  ids.b = await item("Beta");
  await sql(c, `insert into item_image_embeddings (item_id, image_path, model, embedding) values ($1, 'p/a', $3, $4), ($2, 'p/b', $3, $5)`, [ids.a, ids.b, MODEL, vec({ 1: 1 }), vec({ 1: 0.95, 3: 0.31 })]);
  await sql(c, `insert into image_tag_vocab (tag, model, embedding) values ('alpha', $1, $2), ('beta', $1, $3)`, [MODEL, vec({ 1: 1 }), vec({ 3: 1 })]);
  await sql(c, `insert into item_image_attributes (item_id, model, colors, tags) values ($1, $3, '{red}', '{alpha}'), ($2, $3, '{blue}', '{beta}')`, [ids.a, ids.b, MODEL]);
});
after(async () => {
  await c.end();
});

test("the one-call search returns the same rows and the same hints as the two separate calls", async () => {
  const q = vec({ 1: 1 });
  const rows = await as("anon", `select item_id, similarity, type_id, type_name, restricted, variant_id, variant_param from search_items_by_image($1, 48, 0.1, 0.06, 0.5, $2)`, [q, MODEL]);
  const hints = (await as("anon", `select image_search_hints($1, $2::uuid[], 3, $3) as h`, [q, rows.map((r) => r.item_id), MODEL]))[0].h;
  const one = (await as("anon", `select search_items_by_image_ranked($1, 48, 0.1, 0.06, 0.5, $2) as r`, [q, MODEL]))[0].r;
  assert.ok(rows.length > 0);
  assert.deepEqual(one.rows.map((r) => r.item_id), rows.map((r) => r.item_id));
  assert.deepEqual(one.rows.map((r) => Number(r.similarity)), rows.map((r) => Number(r.similarity)));
  assert.deepEqual(one.hints, hints);
});

test("no matches give an empty list and empty hints items", async () => {
  const one = (await as("anon", `select search_items_by_image_ranked($1, 48, 0.99, 0.06, 0, $2) as r`, [vec({ 9: 1 }), MODEL]))[0].r;
  assert.deepEqual(one.rows, []);
  assert.deepEqual(one.hints.items, []);
});
