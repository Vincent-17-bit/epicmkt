import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, connect, seedFixtures, tx, sql, rejects, ids, asA, asAdmin } from "./db.mjs";

let c;
let shoe;
let shirt;

before(async () => {
  c = await connect(await createDatabase());
  await seedFixtures(c);
  await sql(c, `update public.admins set role = 'owner' where user_id = '${ids.admin}';
                update public.businesses set status = 'live', paid_until = now() + interval '20 days' where id = '${ids.bizA}'`);
  const add = async (name, brand) => (await sql(c, `insert into public.items (business_id, name, brand, price) values ($1, $2, $3, 100) returning id`, [ids.bizA, name, brand]))[0].id;
  shoe = await add("Running shoe", "Nike");
  shirt = await add("Plain shirt", null);
});
after(async () => { await c.end(); });

const set = (who, all, brands, items) => tx(c, who, (k) => sql(k, `select public.admin_set_official_store($1, $2, $3, null, $4::uuid[])`, [ids.bizA, all, brands, items]), { commit: true });
const labelled = async () => (await tx(c, asA, (k) => sql(k, `select item_id from public.official_item_ids where business_id = $1`, [ids.bizA]))).map((r) => r.item_id).sort();

test("the label follows the chosen brand and the chosen products", async () => {
  await set(asAdmin, false, ["nike"], []);
  assert.deepEqual(await labelled(), [shoe]);
  await set(asAdmin, false, [], [shirt]);
  assert.deepEqual(await labelled(), [shirt]);
  const list = (await tx(c, asAdmin, (k) => sql(k, `select public.admin_official_stores_list() as r`)))[0].r;
  assert.deepEqual([list[0].all, list[0].items], [false, [shirt]]);
});

test("a seller cannot make a shop official, and only the shop's own products can be chosen", async () => {
  await rejects(asA, `select public.admin_set_official_store('${ids.bizA}', true, '{}', null, '{}')`, [], /forbidden/);
  await rejects(asAdmin, `select public.admin_set_official_store('${ids.bizB}', false, '{}', null, array['${shoe}']::uuid[])`, [], /invalid_item/);
  await rejects(asA, `insert into public.official_stores (business_id) values ('${ids.bizA}')`, [], /permission denied|row-level/);
});
