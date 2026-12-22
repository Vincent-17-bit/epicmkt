import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, connect, sql } from "./db.mjs";

let c;
const OLD = "old:q8";
const NEW = "new:fp32";
const ids = {};

const unit = (k) => {
  const v = new Array(512).fill(0);
  v[k] = 1;
  return `[${v.join(",")}]`;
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

const search = (model) => as("anon", `select item_id from search_items_by_image($1, 48, 0.1, 1, 0, $2)`, [unit(1), model]);
const hints = (model) => as("anon", `select image_search_hints($1, $2::uuid[], 3, $3) as h`, [unit(1), [ids.oldItem, ids.newItem], model]);

before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_image_model_filter" }));
  await sql(c, `insert into categories (id, name, grp, tier, sort) values ('mf-shop', 'Shop', 'Retail', 'A', 1) on conflict do nothing`);
  await sql(c, `insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000fff71', 'mf@test') on conflict do nothing`);
  const biz = (await sql(c, `insert into businesses (id, seller_id, user_id, slug, name, category_id, plan_key, status, phone, paid_until)
    values (gen_random_uuid(), 'ESMF01', '00000000-0000-0000-0000-0000000fff71', 'mf-01', 'MF Mall', 'mf-shop', 'standard', 'live', '+254713000171', now() + interval '60 days') returning id`))[0].id;
  const item = async (name) => (await sql(c, `insert into items (business_id, name, price, visible, draft) values ($1, $2, 100, true, false) returning id`, [biz, name]))[0].id;
  ids.oldItem = await item("Old Model Mug");
  ids.newItem = await item("New Model Mug");
  await sql(c, `insert into item_image_embeddings (item_id, image_path, model, embedding) values ($1, 'p/old', $3, $4), ($2, 'p/new', $5, $4)`, [ids.oldItem, ids.newItem, OLD, unit(1), NEW]);
  await sql(c, `insert into image_tag_vocab (tag, model, embedding) values ('oldtag', $1, $3), ('newtag', $2, $3)`, [OLD, NEW, unit(1)]);
  await sql(c, `insert into item_image_attributes (item_id, model, colors, tags) values ($1, $3, '{red}', '{oldtag}'), ($2, $4, '{blue}', '{newtag}')`, [ids.oldItem, ids.newItem, OLD, NEW]);
});
after(async () => {
  await c.end();
});

test("a search with a model only sees vectors of that model", async () => {
  assert.deepEqual((await search(NEW)).map((r) => r.item_id), [ids.newItem]);
  assert.deepEqual((await search(OLD)).map((r) => r.item_id), [ids.oldItem]);
  assert.deepEqual((await search("none:fp32")).map((r) => r.item_id), []);
});

test("a search without a model still sees every vector", async () => {
  const found = (await search(null)).map((r) => r.item_id).sort();
  assert.deepEqual(found, [ids.oldItem, ids.newItem].sort());
});

test("hints with a model read only that model's tags and attributes", async () => {
  const next = (await hints(NEW))[0].h;
  assert.deepEqual(next.queryTags, ["newtag"]);
  assert.deepEqual(next.items.map((i) => i.id), [ids.newItem]);
  const old = (await hints(OLD))[0].h;
  assert.deepEqual(old.queryTags, ["oldtag"]);
  assert.deepEqual(old.items.map((i) => i.id), [ids.oldItem]);
});

test("hints without a model keep the earlier behaviour", async () => {
  const all = (await as("anon", `select image_search_hints($1, $2::uuid[]) as h`, [unit(1), [ids.oldItem, ids.newItem]]))[0].h;
  assert.equal(all.queryTags.length, 2);
  assert.equal(all.items.length, 2);
});
