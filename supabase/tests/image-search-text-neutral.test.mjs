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

const search = (weight) => as("anon", `select item_id from search_items_by_image($1, 48, 0.1, 0.06, $2, $3)`, [vec({ 1: 1 }), weight, MODEL]);

before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_text_neutral" }));
  await sql(c, `insert into categories (id, name, grp, tier, sort) values ('tn-shop', 'Shop', 'Retail', 'A', 1) on conflict do nothing`);
  await sql(c, `insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000fff72', 'tn@test') on conflict do nothing`);
  const biz = (await sql(c, `insert into businesses (id, seller_id, user_id, slug, name, category_id, plan_key, status, phone, paid_until)
    values (gen_random_uuid(), 'ESTN01', '00000000-0000-0000-0000-0000000fff72', 'tn-01', 'TN Mall', 'tn-shop', 'standard', 'live', '+254713000172', now() + interval '60 days') returning id`))[0].id;
  const item = async (name) => (await sql(c, `insert into items (business_id, name, price, visible, draft) values ($1, $2, 100, true, false) returning id`, [biz, name]))[0].id;
  ids.withText = await item("Has Text Vector");
  ids.noText = await item("No Text Vector Yet");
  await sql(c, `insert into item_image_embeddings (item_id, image_path, model, embedding) values ($1, 'p/a', $3, $4), ($2, 'p/b', $3, $5)`, [ids.withText, ids.noText, MODEL, vec({ 1: 1 }), vec({ 1: 0.95, 3: 0.31 })]);
  await sql(c, `insert into item_text_embeddings (item_id, model, embedding, source_hash) values ($1, $2, $3, 'h')`, [ids.withText, MODEL, vec({ 2: 1 })]);
});
after(async () => {
  await c.end();
});

test("an item without a text vector does not outrank items that have one when text weight is on", async () => {
  const found = (await search(0.5)).map((r) => r.item_id);
  assert.equal(found[0], ids.withText);
  assert.ok(found.includes(ids.noText));
});

test("with text weight 0 the better photo match is first", async () => {
  const found = (await search(0)).map((r) => r.item_id);
  assert.equal(found[0], ids.withText);
});

test("with text weight on and no text vectors at all, photo similarity decides", async () => {
  await sql(c, `delete from item_text_embeddings`);
  const found = (await search(0.5)).map((r) => r.item_id);
  assert.equal(found[0], ids.withText);
});
