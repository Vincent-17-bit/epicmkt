import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, connect, sql } from "./db.mjs";

let c;
const MODEL = "test:q8";
const ids = {};

const unit = (k, mix = {}) => {
  const v = new Array(512).fill(0);
  v[k] = 1;
  for (const [i, w] of Object.entries(mix)) v[Number(i)] = w;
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

const search = (vector, { margin = 0.04, min = 0.1 } = {}) =>
  as("anon", `select * from search_items_by_image($1::extensions.vector, 48, $2, 1, 0, null, 0, $3)`, [vector, min, margin]);

const business = async (suffix, userSuffix, category) => {
  await sql(c, `insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000fff${userSuffix}', 'rv${suffix}@test') on conflict do nothing`);
  return (await sql(c, `insert into businesses (id, seller_id, user_id, slug, name, category_id, plan_key, status, phone, paid_until)
    values (gen_random_uuid(), 'ESRV${suffix}', '00000000-0000-0000-0000-0000000fff${userSuffix}', 'rv-${suffix}', 'RV Mall ${suffix}', $1, 'standard', 'live', '+2547130001${suffix}', now() + interval '60 days') returning id`, [category]))[0].id;
};

const item = async (biz, name) => (await sql(c, `insert into items (business_id, name, price, visible, draft) values ($1, $2, 100, true, false) returning id`, [biz, name]))[0].id;

before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_image_restricted" }));
  await sql(c, `insert into categories (id, name, grp, tier, sort) values ('rv-shop', 'Shop', 'Retail', 'A', 1), ('rv-chemist', 'Chemist or pharmacy', 'Health', 'A', 2) on conflict do nothing`);
  await sql(c, `update categories set photo_match_restricted = true where id = 'rv-chemist'`);
  ids.shop = await business("01", "01", "rv-shop");
  ids.chem = await business("02", "02", "rv-chemist");
  ids.plain = await item(ids.shop, "Plain Mug");
  ids.syrup = await item(ids.chem, "Cough Syrup");
  ids.tee = await item(ids.shop, "Variant Tee");
  ids.hidden = await item(ids.shop, "Hidden Mug");
  await sql(c, `update items set visible = false where id = $1`, [ids.hidden]);
  await sql(c, `insert into item_media (item_id, business_id, kind, path, mime) values ($1, $2, 'image', 'p/plain', 'image/jpeg'), ($3, $2, 'image', 'p/hidden', 'image/jpeg')`, [ids.plain, ids.shop, ids.hidden]);
  await sql(c, `insert into item_image_embeddings (item_id, image_path, model, embedding) values ($1, 'p/plain', $4, $5), ($2, 'p/syrup', $4, $6), ($3, 'p/hidden', $4, $5)`, [ids.plain, ids.syrup, ids.hidden, MODEL, unit(1), unit(2)]);
});
after(async () => {
  await c.end();
});

test("the restricted words match whole words and keep electronics tablets out", async () => {
  const check = async (name, group, expected) =>
    assert.equal((await sql(c, `select photo_match_restricted_name($1, $2) as r`, [name, group]))[0].r, expected, `${name} / ${group}`);
  await check("Paracetamol Tablets", "", true);
  await check("Tablets", "Pharmacy", true);
  await check("Tablets", "Electronics", false);
  await check("Tablet Stand", "Home", false);
  await check("Coffee Capsule Machine", "", false);
  await check("Capsules", "", true);
  await check("Vitamin C Serum", "", false);
  await check("Vitamins", "", true);
  await check("Drugstore", "", true);
  await check("Supplementary Reading", "", false);
  await check("Apple Cider Vinegar Tablets", "", true);
});

test("a category flagged as restricted marks its products restricted and gives them no variant", async () => {
  const rows = await search(unit(2));
  const syrup = rows.find((r) => r.item_id === ids.syrup);
  assert.equal(syrup.restricted, true);
  assert.equal(syrup.variant_id, null);
  assert.equal(syrup.variant_param, null);
});

test("a normal product is not restricted, and a hidden product never appears", async () => {
  const rows = await search(unit(1));
  assert.equal(rows.find((r) => r.item_id === ids.plain).restricted, false);
  assert.equal(rows.some((r) => r.item_id === ids.hidden), false);
});

test("the closest variant is returned only when it leads by the variant margin", async () => {
  const red = (await sql(c, `insert into item_media (item_id, business_id, kind, path, mime) values ($1, $2, 'image', 'p/tee-red', 'image/jpeg') returning id`, [ids.tee, ids.shop]))[0].id;
  const blue = (await sql(c, `insert into item_media (item_id, business_id, kind, path, mime) values ($1, $2, 'image', 'p/tee-blue', 'image/jpeg') returning id`, [ids.tee, ids.shop]))[0].id;
  const vr = (await sql(c, `insert into item_variants (item_id, business_id, combo_key, choice, media_ids) values ($1, $2, 'colour=red', '{"colour":"red"}', array[$3::uuid]) returning id`, [ids.tee, ids.shop, red]))[0].id;
  const vb = (await sql(c, `insert into item_variants (item_id, business_id, combo_key, choice, media_ids) values ($1, $2, 'colour=blue', '{"colour":"blue"}', array[$3::uuid]) returning id`, [ids.tee, ids.shop, blue]))[0].id;
  await sql(c, `insert into item_image_embeddings (item_id, image_path, model, embedding, variant_id) values ($1, 'p/tee-red', $2, $3, $4), ($1, 'p/tee-blue', $2, $5, $6)`, [ids.tee, MODEL, unit(10), vr, unit(11), vb]);
  const near = await search(unit(10, { 11: 0.2 }));
  const row = near.find((r) => r.item_id === ids.tee);
  assert.equal(row.variant_id, vr);
  assert.equal(row.variant_param, "red");
  const tight = await search(unit(10, { 11: 0.2 }), { margin: 0.9 });
  assert.equal(tight.find((r) => r.item_id === ids.tee).variant_param, null);
  const tie = await search(unit(10, { 11: 1 }));
  assert.equal(tie.find((r) => r.item_id === ids.tee).variant_param, null);
});

test("a photo shared by two variants has no variant, and the indexer is told so", async () => {
  const shared = await item(ids.shop, "Shared Photo Tee");
  const media = (await sql(c, `insert into item_media (item_id, business_id, kind, path, mime) values ($1, $2, 'image', 'p/shared', 'image/jpeg') returning id`, [shared, ids.shop]))[0].id;
  await sql(c, `insert into item_variants (item_id, business_id, combo_key, choice, media_ids) values ($1, $2, 'size=s', '{"size":"s"}', array[$3::uuid]), ($1, $2, 'size=m', '{"size":"m"}', array[$3::uuid])`, [shared, ids.shop, media]);
  const rows = await sql(c, `select * from items_missing_embeddings($1, 100) where item_id = $2`, [MODEL, shared]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].variant_id, null);
});

test("items_missing_embeddings skips drafts and hidden items, and clamps the limit", async () => {
  const draft = await item(ids.shop, "Draft Mug");
  await sql(c, `update items set draft = true where id = $1`, [draft]);
  await sql(c, `insert into item_media (item_id, business_id, kind, path, mime) values ($1, $2, 'image', 'p/draft', 'image/jpeg'), ($3, $2, 'image', 'p/hidden-media', 'image/jpeg')`, [draft, ids.shop, ids.hidden]);
  const all = await sql(c, `select item_id from items_missing_embeddings($1, 100)`, [MODEL]);
  assert.equal(all.some((r) => r.item_id === draft || r.item_id === ids.hidden), false);
  assert.equal((await sql(c, `select count(*)::int as n from items_missing_embeddings($1, 0)`, [MODEL]))[0].n <= 1, true);
  assert.equal((await sql(c, `select count(*)::int as n from items_missing_embeddings($1, 999999)`, [MODEL]))[0].n <= 1000, true);
  await assert.rejects(as("anon", `select * from items_missing_embeddings($1, 10)`, [MODEL]));
});

test("tags and colours are saved for indexed products and read back for public items only", async () => {
  await sql(c, `insert into image_tag_vocab (tag, model, embedding) values ('mug', $1, $2), ('chair', $1, $3), ('lamp', $1, $4)`, [MODEL, unit(1), unit(30), unit(31)]);
  const missing = await sql(c, `select item_id from items_missing_attributes($1, 100)`, [MODEL]);
  assert.equal(missing.some((r) => r.item_id === ids.plain), true);
  assert.equal(missing.some((r) => r.item_id === ids.hidden), false);
  const tags = (await sql(c, `select save_image_attributes($1, $2, array['white'], 2) as t`, [ids.plain, MODEL]))[0].t;
  assert.equal(tags[0], "mug");
  assert.equal(tags.length, 2);
  await sql(c, `select save_image_attributes($1, $2, array['black'], 1)`, [ids.hidden, MODEL]);
  const after = await sql(c, `select item_id from items_missing_attributes($1, 100)`, [MODEL]);
  assert.equal(after.some((r) => r.item_id === ids.plain), false);
  const hints = (await as("anon", `select image_search_hints($1::extensions.vector, $2::uuid[]) as h`, [unit(1), [ids.plain, ids.hidden]]))[0].h;
  assert.equal(hints.queryTags[0], "mug");
  assert.deepEqual(hints.items.map((i) => i.id), [ids.plain]);
  assert.deepEqual(hints.items[0].colors, ["white"]);
});

test("anon cannot read the attribute tables or call the indexer functions", async () => {
  await assert.rejects(as("anon", `select * from item_image_attributes`));
  await assert.rejects(as("anon", `select * from image_tag_vocab`));
  await assert.rejects(as("anon", `select save_image_attributes($1, $2, '{}', 3)`, [ids.plain, MODEL]));
  await assert.rejects(as("anon", `select * from items_missing_attributes($1, 10)`, [MODEL]));
});
