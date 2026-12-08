import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createDatabase, connect, seedFixtures, tx, sql, ids } from "./db.mjs";
import { EMPTY_SEARCH, searchProducts } from "../../shared/src/search/index.js";
import { gradeOf, parse } from "../../tests/search-golden/run.mjs";

const read = (f) => JSON.parse(readFileSync(new URL(`../../tests/search-golden/${f}`, import.meta.url), "utf8"));
const uuid = (s) => { const h = createHash("sha1").update(s).digest("hex"); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const gain = (g) => 2 ** g - 1;
const dcg = (gs) => gs.reduce((s, g, i) => s + gain(g) / Math.log2(i + 2), 0);
const pts = (x) => Math.round(x * 1000) / 10;
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

let c;
let products;
let byUuid;

before(async () => {
  products = read("fixture.json");
  c = await connect(await createDatabase({ database: "epicmkt_test_search_parity" }));
  await seedFixtures(c);
  await sql(c, `update businesses set paid_until = now() + interval '30 days'`);
  byUuid = new Map(products.map((p) => [uuid(p.id), p]));
  const rows = products.map((p, i) => [uuid(p.id), i % 2 ? ids.bizA : ids.bizB, p.name, p.brand ?? null, p.regularPrice]);
  await sql(
    c,
    `insert into items (id, business_id, name, brand, price, created_at)
     select r[1]::uuid, r[2]::uuid, r[3], nullif(r[4], ''), r[5]::numeric, now() - interval '2 days'
     from jsonb_array_elements($1::jsonb) j, lateral (select array(select jsonb_array_elements_text(j))) a(r)`,
    [JSON.stringify(rows.map((r) => r.map(String).map((v, k) => (k === 3 && v === "null" ? "" : v))))]
  );
});
after(async () => {
  await c.end();
});

const dbOrder = async (q) => {
  const out = (await tx(c, { role: "anon" }, (k) => sql(k, `select public.search_product_candidates($1, 600) as out`, [q])))[0].out;
  return out.items.map((i) => byUuid.get(i.id)).filter(Boolean);
};

test("database candidates against the in-memory ranking over the golden set", async () => {
  const queries = read("queries.json").filter((e) => !(e.grades.length === 1 && e.grades[0] === "EMPTY"));
  const rows = [];
  for (const e of queries) {
    const rules = parse(e.grades);
    const ideal = dcg(products.map((p) => gradeOf(rules, p)).sort((a, b) => b - a).slice(0, 10));
    const js = searchProducts(products, { ...EMPTY_SEARCH, q: e.q }).items.slice(0, 16);
    const db = await dbOrder(e.q);
    const dbIds = new Set(db.map((p) => p.id));
    rows.push({
      q: e.q, split: e.split,
      dbNdcg: dcg(db.slice(0, 10).map((p) => gradeOf(rules, p))) / ideal,
      dbEmpty: db.length === 0,
      recall16: js.length ? js.filter((p) => dbIds.has(p.id)).length / js.length : 1,
      sameTop1: js.length && db.length ? (js[0].id === db[0].id ? 1 : 0) : null
    });
  }
  const sum = (rs) => ({ queries: rs.length, dbNdcg10: pts(mean(rs.map((r) => r.dbNdcg))), dbZeroResult: pts(mean(rs.map((r) => (r.dbEmpty ? 1 : 0)))), recallOfMemoryTop16: pts(mean(rs.map((r) => r.recall16))), sameTop1: pts(mean(rs.filter((r) => r.sameTop1 !== null).map((r) => r.sameTop1))) });
  const result = { tune: sum(rows.filter((r) => r.split === "tune")), heldout: sum(rows.filter((r) => r.split === "heldout")), all: sum(rows) };
  console.log(`# search-parity ${JSON.stringify(result)}`);
  console.log(`# search-parity worst ${JSON.stringify(rows.sort((a, b) => a.dbNdcg - b.dbNdcg).slice(0, 10).map((r) => [r.q, pts(r.dbNdcg)]))}`);
  assert.ok(result.all.queries > 150);
  assert.ok(result.all.dbNdcg10 >= 48, `database NDCG@10 ${result.all.dbNdcg10} fell below 48`);
  assert.ok(result.all.dbZeroResult <= 22, `database zero-result rate ${result.all.dbZeroResult} rose above 22`);
  assert.ok(result.all.recallOfMemoryTop16 >= 60, `recall of the in-memory top 16 ${result.all.recallOfMemoryTop16} fell below 60`);
});
