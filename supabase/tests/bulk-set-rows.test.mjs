import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, connect, seedFixtures, tx, sql, ids, asA } from "./db.mjs";

let c;
before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_set_rows" }));
  await seedFixtures(c);
  await sql(c, `update plans set items_limit = 600 where category_id = 'barber'`);
});
after(async () => { await c.end(); });
beforeEach(async () => {
  await sql(c, `delete from flash_sales; delete from item_history; delete from items`);
  await sql(c, `update businesses set status = 'live', paid_until = now() + interval '30 days'`);
});

const item = async (name, extra = {}) => {
  const f = { price: 1000, price_type: "fixed", availability: "available", visible: true, ...extra };
  const keys = Object.keys(f);
  return (await sql(c, `insert into items (business_id, name, ${keys.join(",")}) values ($1, $2, ${keys.map((_, i) => `$${i + 3}`).join(",")}) returning id`, [ids.bizA, name, ...Object.values(f)]))[0].id;
};
const rows = (list, action = "set_rows") =>
  tx(c, asA, (k) => sql(k, `select seller_bulk_items($1, $2::uuid[], $3::jsonb) as r`, [action, list.map((r) => r.id), JSON.stringify({ rows: list })]), { commit: true }).then((r) => r[0].r);
const get = async (id) => (await sql(c, `select price::float8 as price, sale_price::float8 as sale, availability, stock_count from items where id = $1`, [id]))[0];
const reasons = (r) => Object.fromEntries(r.failed.map((f) => [f.id, f.reason]));

test("prices and stock flags of several items save in one call, with what each row had before", async () => {
  const a = await item("Fade");
  const b = await item("Beard", { price: 500 });
  const r = await rows([{ id: a, price: 1200 }, { id: b, availability: "out_of_stock" }]);
  assert.equal(r.affected, 2);
  assert.deepEqual(r.failed, []);
  assert.deepEqual(r.applied.find((x) => x.id === a).before, { price: 1000, salePrice: null, availability: "available", stockCount: null });
  assert.equal((await get(a)).price, 1200);
  assert.equal((await get(b)).availability, "out_of_stock");
});

test("one bad row is reported and the others still save", async () => {
  const ok = await item("Fade");
  const flash = await item("Beard");
  await sql(c, `insert into flash_sales (business_id, item_id, starts_at, ends_at, discount_type, discount_value) values ($1, $2, now(), now() + interval '6 hours', 'percent', 20)`, [ids.bizA, flash]);
  const contact = await item("Quote", { price_type: "contact", price: null });
  const r = await rows([{ id: ok, price: 1100 }, { id: flash, price: 900 }, { id: contact, price: 50 }, { id: ok.replace(/.$/, ok.endsWith("0") ? "1" : "0"), price: 5 }]);
  assert.equal(r.affected, 1);
  assert.equal(reasons(r)[flash], "in_flash_sale");
  assert.equal(reasons(r)[contact], "no_fixed_price");
  assert.equal((await get(ok)).price, 1100);
  assert.equal((await get(flash)).price, 1000);
});

test("a row is all or nothing: a good price with a refused stock flag changes neither", async () => {
  const counted = await item("Counted", { track_stock: true, stock_count: 0, availability: "out_of_stock" });
  const r = await rows([{ id: counted, price: 700, availability: "available" }]);
  assert.equal(r.affected, 0);
  assert.equal(reasons(r)[counted], "needs_count");
  assert.deepEqual(await get(counted), { price: 1000, sale: null, availability: "out_of_stock", stock_count: 0 });
});

test("invalid prices are refused per row", async () => {
  const a = await item("Fade");
  for (const price of [0, -5, "abc", 10000000000]) {
    const r = await rows([{ id: a, price }]);
    assert.equal(reasons(r)[a], "invalid_price", String(price));
  }
  assert.equal((await get(a)).price, 1000);
});

test("items with quantity prices or options keep their price", async () => {
  const tiered = await item("Bulk", { price_type: "from", price_tiers: JSON.stringify([{ minQty: 1, maxQty: 9, unitPrice: 1000 }, { minQty: 10, maxQty: null, unitPrice: 800 }]) });
  const r = await rows([{ id: tiered, price: 900 }]);
  assert.equal(reasons(r)[tiered], "has_tiers");
});

test("a sale price that is no longer below the new price is cleared, and undo puts it back", async () => {
  const a = await item("Fade", { sale_price: 900 });
  const down = await rows([{ id: a, price: 800 }]);
  assert.deepEqual(await get(a), { price: 800, sale: null, availability: "available", stock_count: null });
  const back = down.applied.map((x) => ({ id: x.id, price: x.before.price, salePrice: x.before.salePrice, availability: x.before.availability, stockCount: x.before.stockCount }));
  const undone = await rows(back);
  assert.equal(undone.affected, 1);
  assert.deepEqual(await get(a), { price: 1000, sale: 900, availability: "available", stock_count: null });
});

test("a counted item going out of stock drops to zero, and undo restores the count", async () => {
  const a = await item("Counted", { track_stock: true, stock_count: 7 });
  const r = await rows([{ id: a, availability: "out_of_stock" }]);
  assert.equal((await get(a)).stock_count, 0);
  const b = r.applied[0].before;
  await rows([{ id: a, availability: b.availability, stockCount: b.stockCount }]);
  assert.deepEqual(await get(a), { price: 1000, sale: null, availability: "available", stock_count: 7 });
});

test("the price change lands in the item history", async () => {
  const a = await item("Fade");
  await rows([{ id: a, price: 1300 }]);
  const h = await sql(c, `select field, new_value from item_history where item_id = $1`, [a]);
  assert.ok(h.some((x) => x.field === "price"), JSON.stringify(h));
});

test("only the seller's own items can change, and the call is limited to 500 rows", async () => {
  const other = (await sql(c, `insert into items (business_id, name, price, price_type, availability, visible) values ($1, 'Theirs', 100, 'fixed', 'available', true) returning id`, [ids.bizB]))[0].id;
  const r = await tx(c, asA, (k) => sql(k, `select seller_bulk_items('set_rows', $1::uuid[], $2::jsonb) as r`, [[other], JSON.stringify({ rows: [{ id: other, price: 1 }] })]), { commit: true });
  assert.equal(r[0].r.affected, 0);
  assert.equal(r[0].r.failed[0].reason, "not_found");
  const many = Array.from({ length: 501 }, () => ({ id: other, price: 1 }));
  await assert.rejects(() => rows(many), /invalid_rows|too_many_items/);
  await assert.rejects(() => tx(c, asA, (k) => sql(k, `select seller_bulk_items('set_rows', $1::uuid[], '{}'::jsonb)`, [[other]])), /invalid_rows/);
});

test("undo can put back limited stock and unavailable", async () => {
  const a = await item("Few", { availability: "limited_stock" });
  const r = await rows([{ id: a, availability: "out_of_stock" }]);
  await rows([{ id: a, availability: r.applied[0].before.availability }]);
  assert.equal((await get(a)).availability, "limited_stock");
  const bad = await rows([{ id: a, availability: "sold" }]);
  assert.equal(reasons(bad)[a], "invalid_availability");
});
