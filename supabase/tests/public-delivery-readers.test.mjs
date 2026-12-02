import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, connect, seedFixtures, tx, sql, rejects, ids, asA } from "./db.mjs";

let c;
before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_public_delivery" }));
  await seedFixtures(c);
  await sql(c, `update businesses set status = 'live', paid_until = now() + interval '30 days', delivers = true, delivery_fee = 150, delivery_radius_km = 5`);
  await sql(c, `insert into business_delivery_bands (business_id, position, up_to_km, fee) values ($1, 1, 10, 100), ($1, 2, 25, 150)`, [ids.bizA]);
  await sql(c, `insert into business_overseas (business_id, ships, countries, note) values ($1, true, '{ZA,IN}', 'Courier only')`, [ids.bizA]);
});
after(async () => { await c.end(); });

const read = (who) => tx(c, who, (k) => sql(k, `select id, delivery from public_businesses order by id`));

for (const [name, who] of [["a visitor", { role: "anon" }], ["a signed-in user", { role: "authenticated", sub: ids.userB }], ["the owner", asA]]) {
  test(`${name} can read the shop list with delivery bands and overseas shipping`, async () => {
    const rows = await read(who);
    const shop = rows.find((r) => r.id === ids.bizA);
    assert.deepEqual(shop.delivery.bands, [{ upToKm: 10, fee: 100 }, { upToKm: 25, fee: 150 }]);
    assert.deepEqual(shop.delivery.overseas, { ships: true, countries: ["ZA", "IN"], note: "Courier only" });
    assert.equal(rows.find((r) => r.id === ids.bizB).delivery.overseas, undefined);
  });
}

test("the two tables themselves stay closed to visitors", async () => {
  await rejects(c, { role: "anon" }, `select * from business_overseas`, [], /permission denied/);
  await rejects(c, { role: "anon" }, `select * from business_delivery_bands`, [], /permission denied/);
  await rejects(c, { role: "authenticated", sub: ids.userB }, `select * from business_overseas`, [], /permission denied/);
});
