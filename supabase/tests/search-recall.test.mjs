import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createDatabase, connect, seedFixtures, tx, sql, ids } from "./db.mjs";

let c;
const anon = { role: "anon" };
const as = (who, text, params) => tx(c, who, (k) => sql(k, text, params));
const candidates = async (q) => (await as(anon, `select public.search_product_candidates($1, 600) as out`, [q]))[0].out;
const names = (out) => out.items.map((i) => i.name);
const spec = (label, value) => ({ group: "Features & Specs", label, value });

const add = async (name, { brand = null, section = null, short = null, specs = [], highlights = [] } = {}) => {
  const id = randomUUID();
  await sql(
    c,
    `insert into items (id, business_id, name, brand, section, price, created_at, short_description, specs, highlights)
     values ($1, $2, $3, $4, $5, 100, now() - interval '2 days', $6, $7::jsonb, $8::jsonb)`,
    [id, ids.bizA, name, brand, section, short, JSON.stringify(specs), JSON.stringify(highlights)]
  );
  return id;
};

before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_test_search_recall" }));
  await seedFixtures(c);
  await sql(c, `update businesses set paid_until = now() + interval '30 days'`);
  await add("Fabric Sofa 3 Seater", { section: "Furniture" });
  await add("Couch Cover Stretch", { section: "Furniture" });
  await add("Brookside Fresh Milk 500ml", { brand: "Brookside", section: "Dairy" });
  await add("Zebra Print Mug", { section: "Kitchen" });
  await add("Insulated Bottle 750ml", { short: "Keeps drinks cold, leakproof lid" });
  await add("Plain Flask", { short: "A waterproof flask" });
  await add("Waterproof Jacket", { brand: "Columbia" });
  await add("Trail Backpack", { specs: [spec("Material", "Ripstop nylon")], highlights: [{ title: "Rainproof", text: "Sealed seams" }] });
  await add("Phone Stand Aluminium");
});
after(async () => {
  await c.end();
});

test("couch finds a Sofa, and the item literally named couch comes first", async () => {
  const out = await candidates("couch");
  assert.deepEqual(names(out), ["Couch Cover Stretch", "Fabric Sofa 3 Seater"]);
});

test("a word only the description carries finds the item, below every name match", async () => {
  const out = await candidates("waterproof");
  assert.deepEqual(names(out), ["Waterproof Jacket", "Plain Flask"]);
});

test("short descriptions, spec values and highlights are searchable", async () => {
  assert.deepEqual(names(await candidates("leakproof")), ["Insulated Bottle 750ml"]);
  assert.deepEqual(names(await candidates("ripstop")), ["Trail Backpack"]);
  assert.deepEqual(names(await candidates("rainproof")), ["Trail Backpack"]);
});

test("without synonym rows the search is the exact-word search", async () => {
  await sql(c, `begin`);
  try {
    await sql(c, `delete from search_word_synonyms`);
    assert.deepEqual(names((await sql(c, `select public.search_product_candidates('couch', 600) as out`))[0].out), ["Couch Cover Stretch"]);
  } finally {
    await sql(c, `rollback`);
  }
});

test("a synonym is capped at three per word", async () => {
  const rows = await sql(c, `select public.search_tsquery_v2(array['couch'], true)::text as q`);
  assert.equal((rows[0].q.match(/\|/g) ?? []).length, 3);
});

test("nothing matches every word: the most common word is dropped once, and the result says so", async () => {
  await sql(c, `insert into search_terms (kind, key, label, weight) values ('phrase', 'milk', 'milk', 50), ('phrase', 'mug', 'mug', 1)`);
  const out = await candidates("milk mug");
  assert.deepEqual(names(out), ["Zebra Print Mug"]);
  assert.equal(out.dropped, "milk");
  assert.equal((await candidates("mug")).dropped, null);
});

test("spelling is corrected only when dropping a word finds nothing either", async () => {
  await sql(c, `insert into search_terms (kind, key, label, weight) values ('phrase', 'brookside', 'brookside', 3)`);
  const out = await candidates("brooksid");
  assert.deepEqual(names(out), ["Brookside Fresh Milk 500ml"]);
});

test("the candidate call reports dropped as null for a plain match", async () => {
  assert.equal((await candidates("sofa")).dropped, null);
});
