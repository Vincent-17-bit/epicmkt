import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, connect, seedFixtures, sql, ids } from "./db.mjs";

const SIZE = Number(process.env.SEARCH_SCALE_SIZE ?? 200000);
const QUERIES = ["milk", "samsung phone", "phone", "tecno spark 20", "fresh milk 500ml", "sofa", "laptop", "cheap shoes", "waterproof", "a", "mil", "charger", "bread", "tv", "iphone 13", "unga", "refrigerator", "led bulb", "rice", "mlik"];
const stat = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return { median: Math.round(s[Math.floor(s.length / 2)]), p95: Math.round(s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]), max: Math.round(s[s.length - 1]) };
};

let c;

before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_test_search_scale" }));
  await seedFixtures(c);
  await sql(c, `update businesses set paid_until = now() + interval '30 days'`);
  await sql(c, `set session_replication_role = replica`);
  await sql(
    c,
    `insert into items (id, business_id, name, brand, section, price, created_at, short_description, specs, highlights)
     select gen_random_uuid(), case when g % 2 = 0 then $2::uuid else $3::uuid end,
            b || ' ' || n || ' ' || (g % 900 + 100), b, s, 100 + g % 5000, now() - (g % 100000 || ' minutes')::interval,
            case when g % 50 = 0 then 'A durable ' || n || ' that is waterproof and easy to carry' else 'Quality ' || n end,
            case when g % 7 = 0 then jsonb_build_array(jsonb_build_object('group', 'Features & Specs', 'label', 'Colour', 'value', (array['Black','Blue','Red','Green'])[g % 4 + 1])) else '[]'::jsonb end,
            case when g % 11 = 0 then jsonb_build_array(jsonb_build_object('title', 'Fast charging', 'text', 'Full in two hours')) else '[]'::jsonb end
     from generate_series(1, $1::int) g,
          lateral (select (array['Samsung','Tecno','Infinix','Apple','Hisense','Brookside','Daima','Jogoo','Oraimo','Nike','Bata','HP','Dell','Philips','Ramtons'])[g % 15 + 1] as b,
                          (array['phone','milk','fresh milk','laptop','sofa','shoes','charger','bread','tv','led bulb','rice','unga','refrigerator','speaker','watch','mattress','cooker','kettle','cement','paint'])[g % 20 + 1] as n,
                          (array['Electronics','Dairy','Home','Fashion','Food'])[g % 5 + 1] as s) x`,
    [SIZE, ids.bizA, ids.bizB]
  );
  await sql(c, `set session_replication_role = origin`);
  await sql(c, `analyze items`);
});
after(async () => {
  await c.end();
});

test(`candidate search stays bounded and under its timeout on ${SIZE} items`, async () => {
  const times = [];
  for (const q of QUERIES) {
    const t0 = performance.now();
    const out = (await sql(c, `select public.search_product_candidates($1, 600) as out`, [q]))[0].out;
    times.push(performance.now() - t0);
    assert.ok(out.items.length <= 600, `${q}: at most 600 items`);
    assert.ok(out.matched <= 10000, `${q}: looked at no more than 10,000`);
  }
  const result = stat(times);
  console.log(`# search-scale ${JSON.stringify({ items: SIZE, queries: QUERIES.length, ms: result })}`);
  assert.ok(result.max < 5000, `slowest call ${result.max} ms must stay under the 6 s statement timeout with room to spare`);
});
