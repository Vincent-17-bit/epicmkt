import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, connect, seedFixtures, tx, sql, asA, withType } from "./db.mjs";

let c;
before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_card_tiers" }));
  await seedFixtures(c);
  await sql(c, `update plans set items_limit = 20 where category_id = 'barber'`);
});
after(async () => { await c.end(); });
beforeEach(async () => {
  await sql(c, `delete from item_history; delete from items`);
  await sql(c, `update businesses set status = 'live', paid_until = now() + interval '30 days'`);
});

const T = [{ minQty: 1, maxQty: 10, unitPrice: 10 }, { minQty: 11, maxQty: 100, unitPrice: 7 }, { minQty: 101, maxQty: null, unitPrice: 5 }];
const T3 = [{ minQty: 1, maxQty: 49, unitPrice: 40 }, { minQty: 50, maxQty: null, unitPrice: 30 }];
const axes = [{ key: "paper", label: "Paper", display: "button", values: [{ id: "a4", label: "A4" }, { id: "a3", label: "A3" }] }];
const make = async (extra = {}, visible = true) => {
  const fields = { name: "Printing", description: "", section: "Print", price_type: "from", price: 10, unit: "page", availability: "available", ...extra };
  const id = (await tx(c, asA, (k) => sql(k, `select seller_save_item(null::uuid, $1::jsonb) as id`, [JSON.stringify(withType(null, fields))]), { commit: true }))[0].id;
  await sql(c, `update items set visible = $2, draft = false where id = $1`, [id, visible]);
  return id;
};
const from = (ids, who = "anon") => sql(c, `select item_id, price::float8 as price, min_qty from public_items_tier_from($1::uuid[]) order by price`, [ids]).then((r) => r);

test("returns the lowest tier price and the amount it starts at", async () => {
  const id = await make({ priceTiers: T, priceTierMode: "graduated" });
  assert.deepEqual(await from([id]), [{ item_id: id, price: 5, min_qty: 101 }]);
});

test("an option's own tiers count when they are lower", async () => {
  const id = await make({ priceTiers: T, priceTierMode: "whole", options: { axes, variants: [{ choice: { paper: "a4" }, price: 10 }, { choice: { paper: "a3" }, price: 40, priceTiers: [{ minQty: 1, maxQty: 49, unitPrice: 40 }, { minQty: 50, maxQty: null, unitPrice: 3 }] }] } });
  assert.deepEqual(await from([id]), [{ item_id: id, price: 3, min_qty: 50 }]);
});

test("items without tiers and items that are not public are not returned", async () => {
  const plain = await make({ priceTiers: null });
  const hidden = await make({ priceTiers: T3, priceTierMode: "whole" }, false);
  assert.deepEqual(await from([plain, hidden]), []);
});

test("one call prices many items and ignores ids that do not exist", async () => {
  const a = await make({ priceTiers: T3, priceTierMode: "whole" });
  const b = await make({ priceTiers: T, priceTierMode: "whole", name: "Other" });
  const out = await from([a, b, "00000000-0000-0000-0000-000000000000"]);
  assert.deepEqual(out.map((r) => [r.item_id, r.price]), [[b, 5], [a, 30]]);
});

test("an empty list is an empty answer", async () => {
  assert.deepEqual(await from([]), []);
});
