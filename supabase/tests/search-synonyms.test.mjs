import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createDatabase, connect, seedFixtures, tx, sql, ids } from "./db.mjs";

// 0187: the synonym table in the database candidate path, behind search_settings.synonyms_enabled (off until switched on).

let c;
const anon = { role: "anon" };
const service = { role: "service_role" };
const as = (who, text, params) => tx(c, who, (k) => sql(k, text, params));
const run = (who, text, params) => tx(c, who, (k) => sql(k, text, params), { commit: true });
const one = async (who, text, params) => (await as(who, text, params))[0];
const candidates = async (q) => (await one(anon, `select public.search_product_candidates($1, 600) as out`, [q])).out;
const names = (out) => out.items.map((i) => i.name).sort();

const add = async (name) => {
  const id = randomUUID();
  await sql(c, `insert into items (id, business_id, name, price, created_at) values ($1, $2, $3, 100, now() - interval '2 days')`, [id, ids.bizA, name]);
  return id;
};

before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_test_search_synonyms" }));
  await seedFixtures(c);
  await sql(c, `update businesses set paid_until = now() + interval '30 days'`);
  for (const name of ["3 seater Sofa", "Hisense 55 inch Television", "LG 43 inch TV", "Tempered glass screen protector", "Dell 24 inch computer monitor", "Wooden coffee table", "Samsung Fridge 300L"]) await add(name);
});
after(async () => {
  await c.end();
});

test("the flag is off after the migration, so the candidate path is exactly what it was: no synonyms", async () => {
  assert.equal((await one(service, `select synonyms_enabled from public.search_settings`)).synonyms_enabled, false);
  assert.deepEqual(names(await candidates("couch")), []);
  assert.deepEqual(names(await candidates("tv")), ["LG 43 inch TV"]);
});

test("switched on, \"couch\" finds \"Sofa\": older products beyond the snapshot get the same recall", async () => {
  await run(service, `update public.search_settings set synonyms_enabled = true`);
  assert.deepEqual(names(await candidates("couch")), ["3 seater Sofa"]);
  assert.deepEqual(names(await candidates("sofa")), ["3 seater Sofa"]);
});

test("\"tv\" finds TVs and televisions, \"runinga\" the same, and neither finds a screen protector or a monitor", async () => {
  const tv = names(await candidates("tv"));
  assert.deepEqual(tv, ["Hisense 55 inch Television", "LG 43 inch TV"]);
  assert.deepEqual(names(await candidates("runinga")), tv);
  assert.deepEqual(names(await candidates("television")), tv);
});

test("\"screen\" still finds the protector and, through the weaker entry, the monitor", async () => {
  assert.deepEqual(names(await candidates("screen")), ["Dell 24 inch computer monitor", "Tempered glass screen protector"]);
});

test("a synonym is read one hop: \"jokofu\" finds the fridge, and the words the fridge's synonyms name are not followed", async () => {
  assert.deepEqual(names(await candidates("jokofu")), ["Samsung Fridge 300L"]);
  const expanded = (await one(service, `select public.search_tsquery_expanded(array['jokofu']) ::text as q`)).q;
  assert.match(expanded, /'fridge':\*/);
  assert.doesNotMatch(expanded, /'freezer':\*/, "fridge -> freezer would be a second hop");
});

test("every word of a longer query must still match: \"couch grey\" finds nothing here", async () => {
  assert.deepEqual(names(await candidates("couch grey")), []);
});

test("the table is closed to visitors, the expansion is not callable by them, and switching the flag back off restores the old path", async () => {
  await assert.rejects(as(anon, `select * from public.search_word_synonyms`), /permission denied/);
  await assert.rejects(as(anon, `select * from public.search_settings`), /permission denied/);
  await assert.rejects(as(anon, `select public.search_tsquery_expanded(array['couch'])`), /permission denied/);
  await run(service, `update public.search_settings set synonyms_enabled = false`);
  assert.deepEqual(names(await candidates("couch")), []);
});

test("the migration can run again without changing anything", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { join, dirname } = await import("node:path");
  const file = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations", "0187_search_word_synonyms.sql");
  const before = (await one(service, `select count(*)::int as n from public.search_word_synonyms`)).n;
  await run(service, `update public.search_settings set synonyms_enabled = true`);
  await c.query(readFileSync(file, "utf8"));
  assert.equal((await one(service, `select count(*)::int as n from public.search_word_synonyms`)).n, before);
  assert.equal((await one(service, `select synonyms_enabled from public.search_settings`)).synonyms_enabled, true, "a re-run keeps the switch where it was");
  assert.ok(before > 500);
});
