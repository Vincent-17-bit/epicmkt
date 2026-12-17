import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { asA, asB, connect, createDatabase, ids, rejects, seedFixtures, sql, tx } from "./db.mjs";

let c;
before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_overseas" }));
  await seedFixtures(c);
  await sql(c, `update public.businesses set paid_until = now() + interval '30 days', status = 'live'`);
  await sql(c, `update plans set items_limit = 600 where category_id = 'barber'`);
  await sql(c, `insert into product_types (id, slug, name, kind, category_ids, restricted_to, quantity_mode, axes, spec_rows, active, extras)
    values ('test-salt', 'test-salt', 'Test salt', 'good', '{}', '{}', 'units', '[]', '[]', true, '{}') on conflict (id) do nothing`);
});
after(async () => c?.end());
beforeEach(async () => { await sql(c, `delete from business_overseas`); });

const setShip = (ships, countries, note = null, who = asA) => tx(c, who, (k) => sql(k, `select seller_set_shipping($1, $2::text[], $3) as r`, [ships, countries, note]), { commit: true }).then((r) => r[0].r);
const pub = async (id) => (await sql(c, `select delivery from public_businesses where id = $1`, [id]))[0]?.delivery;
const newItem = () => tx(c, asA, (k) => sql(k, `select seller_save_item(null, $1::jsonb) as id`, [JSON.stringify({ name: "Kensalt", price_type: "fixed", price: "100", availability: "available", productTypeId: "test-salt" })]), { commit: true }).then((r) => r[0].id);
const setItem = (id, only, blocked, who = asA) => tx(c, who, (k) => sql(k, `select seller_set_item_shipping($1::uuid, $2, $3::text[]) as r`, [id, only, blocked]), { commit: true }).then((r) => r[0].r);

test("a shop that never set overseas publishes nothing new", async () => {
  assert.equal((await pub(ids.bizA)).overseas, undefined);
});

test("overseas shipping is saved, read back and published with the shop's delivery", async () => {
  const r = await setShip(true, ["za", "IN"], "  Courier only ");
  assert.deepEqual(r, { ships: true, countries: ["ZA", "IN"], note: "Courier only", home: "KE" });
  assert.deepEqual((await pub(ids.bizA)).overseas, { ships: true, countries: ["ZA", "IN"], note: "Courier only" });
  assert.equal((await pub(ids.bizB)).overseas, undefined);
});

test("switched off, it is not published but the list is kept for the seller", async () => {
  await setShip(false, ["ZA"]);
  assert.equal((await pub(ids.bizA)).overseas, undefined);
  assert.deepEqual((await tx(c, asA, (k) => sql(k, `select seller_shipping() as r`)))[0].r.countries, ["ZA"]);
});

test("bad shipping is refused with a named error", async () => {
  // The shop's own country is dropped from the list (0203), so a list of only that is an empty one.
  const cases = [[true, [], "countries_required"], [true, ["KE"], "countries_required"], [true, ["ZAF"], "invalid_countries"], [true, ["ZA", "za"], "invalid_countries"], [true, ["ZA"], "invalid_note", "x".repeat(201)]];
  for (const [ships, list, code, note] of cases) await rejects(c, asA, `select seller_set_shipping($1, $2::text[], $3)`, [ships, list, note ?? null], new RegExp(code));
});

test("an item can be Kenya only or exclude countries, and it is public", async () => {
  const id = await newItem();
  await sql(c, `update items set visible = true, draft = false where id = $1`, [id]);
  assert.deepEqual(await setItem(id, true, ["ZA"]), { localOnly: true, blocked: [] });
  let [p] = await sql(c, `select local_only, blocked_countries from public_items where id = $1`, [id]);
  assert.deepEqual([p.local_only, p.blocked_countries], [true, []]);
  assert.deepEqual(await setItem(id, false, ["za", "BR"]), { localOnly: false, blocked: ["ZA", "BR"] });
  [p] = await sql(c, `select local_only, blocked_countries from public_items where id = $1`, [id]);
  assert.deepEqual([p.local_only, p.blocked_countries], [false, ["ZA", "BR"]]);
});

test("another shop cannot change an item and bad lists are refused", async () => {
  const id = await newItem();
  await rejects(c, asB, `select seller_set_item_shipping($1::uuid, true, '{}')`, [id], /item_not_found/);
  await rejects(c, asA, `select seller_set_item_shipping($1::uuid, false, '{ZAF}')`, [id], /invalid_countries/);
  await rejects(c, asA, `select seller_set_item_shipping($1::uuid, false, '{ZA,ZA}')`, [id], /invalid_countries/);
});
