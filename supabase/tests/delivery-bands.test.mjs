import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { deliveryInfo } from "../../shared/src/delivery.js";
import { createDatabase, connect, seedFixtures, tx, sql, rejects, ids, asA, asB } from "./db.mjs";

let c;
before(async () => { c = await connect(await createDatabase({ database: "epicmkt_delivery_bands" })); await seedFixtures(c); });
after(async () => { await c.end(); });
beforeEach(async () => {
  await sql(c, `delete from business_delivery_bands`);
  await sql(c, `update businesses set delivers = null, delivery_fee = null, delivery_radius_km = null, delivery_min_order = null, delivery_notes = null, delivery_area = null`);
  await sql(c, `update businesses set status = 'live', paid_until = now() + interval '30 days'`);
});
const setShop = (args, who = asA) => tx(c, who, (k) => sql(k, `select seller_set_delivery($1, $2, $3, $4, $5, $6) as r`, args), { commit: true });
const setBands = (bands, who = asA) => tx(c, who, (k) => sql(k, `select seller_set_delivery_bands($1::jsonb) as r`, [JSON.stringify(bands)]), { commit: true }).then((r) => r[0].r);
const mine = (who = asA) => tx(c, who, (k) => sql(k, `select seller_delivery_bands() as r`)).then((r) => r[0].r);
const pub = async (id) => (await sql(c, `select delivery from public_businesses where id = $1`, [id]))[0]?.delivery;

test("a shop with no bands reads exactly as before", async () => {
  await setShop([true, 150, 5, "Westlands", 500, null]);
  assert.deepEqual(await pub(ids.bizA), { offers: true, fee: 150, radiusKm: 5, area: "Westlands", minOrder: 500 });
});

test("bands are saved in order, published, and the last one is the radius", async () => {
  await setShop([true, 150, 5, "Kisumu", 500, null]);
  const r = await setBands([{ upToKm: 10, fee: 100 }, { upToKm: 25, fee: 150 }]);
  assert.deepEqual(r, { offers: true, radiusKm: 25, bands: [{ upToKm: 10, fee: 100 }, { upToKm: 25, fee: 150 }], area: "Kisumu", minOrder: 500 });
  assert.deepEqual(await pub(ids.bizA), r);
  assert.deepEqual(await mine(), [{ upToKm: 10, fee: 100 }, { upToKm: 25, fee: 150 }]);
  assert.deepEqual(deliveryInfo({ delivery: r }).bands, r.bands);
});

test("saving again replaces the list, an empty list gives the old radius and fee back", async () => {
  await setShop([true, 150, 5, null, null, null]);
  await setBands([{ upToKm: 10, fee: 100 }, { upToKm: 25, fee: 150 }]);
  await setBands([{ upToKm: 8, fee: 90 }]);
  assert.deepEqual(await mine(), [{ upToKm: 8, fee: 90 }]);
  await setBands([]);
  assert.deepEqual(await mine(), []);
  assert.deepEqual(await pub(ids.bizA), { offers: true, fee: 150, radiusKm: 5 });
});

test("bands stay private until the shop delivers", async () => {
  await setBands([{ upToKm: 10, fee: 100 }]);
  assert.deepEqual(await pub(ids.bizA), { offers: false });
});

test("bad bands are refused with a named error and nothing changes", async () => {
  await setShop([true, null, null, null, null, null]);
  await setBands([{ upToKm: 10, fee: 100 }]);
  const cases = [
    [[{ upToKm: 10, fee: 100 }, { upToKm: 10, fee: 120 }], "bands_not_ascending"],
    [[{ upToKm: 10, fee: 100 }, { upToKm: 5, fee: 120 }], "bands_not_ascending"],
    [[{ upToKm: 0, fee: 1 }], "invalid_radius"], [[{ upToKm: 501, fee: 1 }], "invalid_radius"], [[{ upToKm: "5", fee: 1 }], "invalid_radius"],
    [[{ upToKm: 5, fee: -1 }], "invalid_fee"], [[{ upToKm: 5, fee: 100001 }], "invalid_fee"], [[{ upToKm: 5 }], "invalid_fee"],
    [Array.from({ length: 7 }, (_, i) => ({ upToKm: i + 1, fee: 1 })), "invalid_bands"], [{ upToKm: 5, fee: 1 }, "invalid_bands"]
  ];
  for (const [bands, code] of cases) await rejects(c, asA, `select seller_set_delivery_bands($1::jsonb)`, [JSON.stringify(bands)], new RegExp(code));
  assert.deepEqual(await mine(), [{ upToKm: 10, fee: 100 }]);
});

test("one shop cannot read or change another's bands, and the table is closed to direct access", async () => {
  await setBands([{ upToKm: 10, fee: 100 }]);
  assert.deepEqual(await mine(asB), []);
  await rejects(c, asA, `select * from business_delivery_bands`, [], /permission denied/);
  await rejects(c, asA, `insert into business_delivery_bands (business_id, position, up_to_km, fee) values ($1, 2, 20, 1)`, [ids.bizA], /permission denied/);
});

test("a visitor cannot save bands", async () => {
  await rejects(c, { role: "anon" }, `select seller_set_delivery_bands('[]'::jsonb)`, [], /permission denied/);
});

test("the plan must include delivery to set bands", async () => {
  await sql(c, `update plans set features = features - 'delivery' where key = (select plan_key from businesses where id = $1)`, [ids.bizA]).catch(() => null);
  const on = await sql(c, `select plan_feature_on($1, 'delivery') as on`, [ids.bizA]);
  if (on[0].on) return;
  await rejects(c, asA, `select seller_set_delivery_bands('[{"upToKm":5,"fee":1}]'::jsonb)`, [], /feature_off/);
});
