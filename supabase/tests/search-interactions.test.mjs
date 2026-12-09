import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, connect, seedFixtures, sql, ids } from "./db.mjs";

// 0188: a search, the results opened from it and the contacts that followed, tied by one random searchId and nothing about a person.

let c;
const A = "20000000-0000-0000-0000-0000000000a1";
const B = "20000000-0000-0000-0000-0000000000a2";

before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_test_search_interactions" }));
  await seedFixtures(c);
  await sql(c, `update businesses set paid_until = now() + interval '30 days'`);
  await sql(c, `insert into items (id, business_id, name) values ('${A}', '${ids.bizA}', 'iPhone 13'), ('${B}', '${ids.bizA}', 'iPhone 13 case')`);
});
after(async () => { await c.end(); });
beforeEach(async () => { await sql(c, `delete from search_interactions`); });

const log = async (ip, kind, o = {}, role = "anon") => {
  await c.query("begin");
  try {
    await c.query(`set local role ${role}`);
    await c.query(`select set_config('request.headers', $1, true)`, [JSON.stringify(ip ? { "cf-connecting-ip": ip } : {})]);
    await c.query(`select log_search_interaction($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`, [
      kind, o.searchId ?? "k3m9x2ab", o.q ?? "iphone", o.item ?? null, o.position ?? null, o.resultCount ?? null, o.page ?? null, o.sort ?? null, o.corrected ?? false, o.shown ?? null
    ]);
  } finally {
    await c.query("commit");
  }
};
const rows = () => sql(c, `select kind, search_id, query_key, item_id, position, result_count, page, sort, corrected, shown from search_interactions order by id`);

test("a search keeps the query, result count, page, sort and the shown items under its searchId", async () => {
  await log("1.1.1.1", "search", { q: "  iPhone  ", resultCount: 10, page: 1, sort: "featured", shown: [A, B] });
  const [r] = await rows();
  assert.equal(r.kind, "search");
  assert.equal(r.search_id, "k3m9x2ab");
  assert.equal(r.query_key, "iphone");
  assert.equal(r.result_count, 10);
  assert.deepEqual(r.shown, [A, B]);
});

test("an open and the contact after it carry the same searchId, with position", async () => {
  await log("1.1.1.1", "search", { resultCount: 10, page: 1, shown: [A, B] });
  await log("1.1.1.1", "open", { item: B, position: 3, resultCount: 10, page: 1 });
  await log("1.1.1.1", "chat", { item: B, position: 3 });
  const r = await rows();
  assert.deepEqual(r.map((x) => x.kind), ["search", "open", "chat"]);
  assert.ok(r.every((x) => x.search_id === "k3m9x2ab"));
  assert.equal(r[1].position, 3);
});

test("the same search, item and kind from one client counts once", async () => {
  for (let i = 0; i < 5; i += 1) await log("1.1.1.1", "open", { item: A, position: 1 });
  await log("2.2.2.2", "open", { item: A, position: 1 });
  assert.equal((await rows()).length, 2);
});

test("nothing is stored for an empty query, a phone number, an email, coordinates, a bad kind, a bad searchId or a missing address", async () => {
  await log("1.1.1.1", "search", { q: "" });
  await log("1.1.1.1", "search", { q: "   " });
  await log("1.1.1.1", "search", { q: "0712 345 678" });
  await log("1.1.1.1", "search", { q: "+254712345678" });
  await log("1.1.1.1", "search", { q: "me@example.com" });
  await log("1.1.1.1", "search", { q: "-0.0917, 34.7680" });
  await log("1.1.1.1", "dance", {});
  await log("1.1.1.1", "search", { searchId: "BAD ID!" });
  await log(null, "search", {});
  assert.equal((await rows()).length, 0);
  await log("1.1.1.1", "search", { q: "2 seater sofa 45000" });
  assert.equal((await rows()).length, 1);
});

test("the query is capped at 80 characters, the shown list at 48, and an unknown item is dropped", async () => {
  await log("1.1.1.1", "search", { q: "x".repeat(200), shown: Array.from({ length: 60 }, () => A) });
  await log("1.1.1.1", "open", { searchId: "zzzzzzzz", item: "30000000-0000-0000-0000-00000000dead", position: 1 });
  const r = await rows();
  assert.equal(r.length, 1);
  assert.equal(r[0].query_key.length <= 80, true);
  assert.equal(r[0].shown.length, 48);
});

test("no address, account or device is stored: only a salted daily hash, not joinable to the other logs", async () => {
  await log("9.9.9.9", "search", {});
  const cols = (await sql(c, `select column_name from information_schema.columns where table_name = 'search_interactions'`)).map((x) => x.column_name);
  for (const bad of ["ip", "ip_address", "user_id", "account_id", "device_id", "phone", "name", "lat", "lng"]) assert.ok(!cols.includes(bad), bad);
  const [h] = await sql(c, `select client_hash from search_interactions`);
  assert.match(h.client_hash, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(await sql(c, `select * from search_interactions`)).includes("9.9.9.9"));
  await log("9.9.9.9", "search", { searchId: "other123" });
  const joined = await sql(c, `select count(*)::int as n from search_interactions i join business_events e on e.client_hash = i.client_hash`);
  assert.equal(joined[0].n, 0);
});

test("one client is limited to 120 rows a minute", async () => {
  for (let i = 0; i < 130; i += 1) await log("3.3.3.3", "search", { searchId: `abcdef${String(i).padStart(3, "0")}` });
  assert.equal((await rows()).length, 120);
});

test("visitors can neither read nor write the table; only the function writes", async () => {
  await c.query("begin");
  await c.query("set local role anon");
  await assert.rejects(c.query(`select * from search_interactions`), /permission denied/);
  await c.query("rollback");
  await c.query("begin");
  await c.query("set local role anon");
  await assert.rejects(c.query(`insert into search_interactions (search_id, kind, query_key, client_hash) values ('abcdefgh','search','x','h')`), /permission denied/);
  await c.query("rollback");
  await c.query("begin");
  await c.query("set local role anon");
  await assert.rejects(c.query(`select * from search_query_item_stats`), /permission denied/);
  await c.query("rollback");
});

test("the aggregate view counts, per query and item, the searches that showed it, opened it and led to a contact", async () => {
  // three searches for "iphone": two showed A and B, one showed only A; A opened twice, B once; B got one chat
  await log("1.1.1.1", "search", { searchId: "search001", resultCount: 2, page: 1, shown: [A, B] });
  await log("1.1.1.1", "open", { searchId: "search001", item: A, position: 1 });
  await log("2.2.2.2", "search", { searchId: "search002", resultCount: 2, page: 1, shown: [A, B] });
  await log("2.2.2.2", "open", { searchId: "search002", item: B, position: 2 });
  await log("2.2.2.2", "view", { searchId: "search002", item: B, position: 2 });
  await log("2.2.2.2", "chat", { searchId: "search002", item: B, position: 2 });
  await log("2.2.2.2", "visit", { searchId: "search002", item: B, position: 2 });
  await log("4.4.4.4", "search", { searchId: "search003", resultCount: 1, page: 1, shown: [A] });
  await log("4.4.4.4", "open", { searchId: "search003", item: A, position: 1 });
  const stats = await sql(c, `select query_key, item_id, impressions, opens, contacts from search_query_item_stats order by item_id`);
  assert.deepEqual(stats.map((s) => ({ ...s, impressions: Number(s.impressions), opens: Number(s.opens), contacts: Number(s.contacts) })), [
    { query_key: "iphone", item_id: A, impressions: 3, opens: 2, contacts: 0 },
    { query_key: "iphone", item_id: B, impressions: 2, opens: 1, contacts: 1 }
  ]);
});

test("the migration can run again without changing anything", async () => {
  const { readFileSync } = await import("node:fs");
  const file = new URL("../migrations/0185_search_interactions.sql", import.meta.url);
  await log("1.1.1.1", "search", {});
  await c.query(readFileSync(file, "utf8"));
  assert.equal((await rows()).length, 1);
});
