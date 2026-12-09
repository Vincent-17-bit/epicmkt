// Migration 0173: a shopper can report one item. The four-argument call (the whole business) keeps working.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, connect, seedFixtures, tx, sql, ids } from "./db.mjs";

let c;
let itemA;
let itemB;
before(async () => { c = await connect(await createDatabase({ database: "epicmkt_reports" })); await seedFixtures(c); });
after(async () => { await c.end(); });
beforeEach(async () => {
  await sql(c, `delete from reports; delete from items; delete from rate_limits`);
  await sql(c, `update businesses set status = 'live', paid_until = now() + interval '30 days'`);
  [{ id: itemA }] = await sql(c, `insert into items (business_id, name, price, price_type, visible, draft, product_type_id) values ($1, 'Haircut', 300, 'fixed', true, false, 'other') returning id`, [ids.bizA]);
  [{ id: itemB }] = await sql(c, `insert into items (business_id, name, price, price_type, visible, draft, product_type_id) values ($1, 'Shave', 150, 'fixed', true, false, 'other') returning id`, [ids.bizB]);
});

// A shopper is anonymous; the function recognises them by request address, so each call sets one.
const report = (args, ip = "203.0.113.7") => tx(c, { role: "anon" }, async (k) => {
  await k.query(`select set_config('request.headers', $1, true)`, [JSON.stringify({ "x-real-ip": ip })]);
  const q = args.item === undefined
    ? await k.query(`select public.submit_report(p_business => $1::uuid, p_reason => $2, p_message => $3, p_contact => $4) as r`, [args.business, args.reason, args.message ?? "", args.contact ?? ""])
    : await k.query(`select public.submit_report(p_business => $1::uuid, p_reason => $2, p_message => $3, p_contact => $4, p_item => $5::uuid) as r`, [args.business, args.reason, args.message ?? "", args.contact ?? "", args.item]);
  return q.rows[0].r;
}, { commit: true });
const stored = () => sql(c, `select business_id, item_id, reason, details from reports order by created_at`);

test("the four-argument call still reports the whole business", async () => {
  assert.deepEqual(await report({ business: ids.bizA, reason: "closed" }), { ok: true });
  assert.deepEqual(await stored(), [{ business_id: ids.bizA, item_id: null, reason: "closed", details: null }]);
});

test("an item of that business can be reported, and the report names it", async () => {
  assert.deepEqual(await report({ business: ids.bizA, reason: "wrong-info", item: itemA, message: "Price is wrong" }), { ok: true });
  const [r] = await stored();
  assert.equal(r.item_id, itemA);
  assert.equal(r.business_id, ids.bizA);
  assert.equal(r.details, "Price is wrong");
});

test("an item of another business is refused as not_found, and nothing is stored", async () => {
  assert.deepEqual(await report({ business: ids.bizA, reason: "scam", item: itemB }), { ok: false, error: "not_found" });
  assert.deepEqual(await stored(), []);
});

test("an item that is unknown, a draft, hidden by admin, or removed is refused the same way", async () => {
  assert.deepEqual(await report({ business: ids.bizA, reason: "scam", item: "00000000-0000-0000-0000-00000000dead" }), { ok: false, error: "not_found" });
  for (const set of ["draft = true", "hidden_by_admin = true", "removed_by_admin = true", "visible = false"]) {
    await sql(c, `update items set ${set} where id = $1`, [itemA]);
    assert.deepEqual(await report({ business: ids.bizA, reason: "scam", item: itemA }, "203.0.113.9"), { ok: false, error: "not_found" }, set);
    await sql(c, `update items set visible = true, draft = false, hidden_by_admin = false, removed_by_admin = false where id = $1`, [itemA]);
  }
  assert.deepEqual(await stored(), []);
});

test("validation keeps its shape with an item: a bad reason is { error: 'invalid', fields }", async () => {
  const r = await report({ business: ids.bizA, reason: "nonsense", item: itemA });
  assert.equal(r.ok, false);
  assert.equal(r.error, "invalid");
  assert.deepEqual(Object.keys(r.fields), ["reason"]);
});

test("the same shopper reporting the same target the same day is stored once; the shop and an item are different targets", async () => {
  await report({ business: ids.bizA, reason: "closed", item: itemA });
  assert.deepEqual(await report({ business: ids.bizA, reason: "closed", item: itemA }), { ok: true });
  assert.equal((await stored()).length, 1);
  await report({ business: ids.bizA, reason: "closed" });
  assert.equal((await stored()).length, 2, "the whole shop is a different target");
  const [{ id: second }] = await sql(c, `insert into items (business_id, name, price, price_type, visible, draft, product_type_id) values ($1, 'Beard trim', 100, 'fixed', true, false, 'other') returning id`, [ids.bizA]);
  await report({ business: ids.bizA, reason: "closed", item: second });
  assert.equal((await stored()).length, 3, "another item is another target");
});

test("the rate limit still stops one address after five reports an hour", async () => {
  const items = [];
  for (let n = 0; n < 6; n += 1) items.push((await sql(c, `insert into items (business_id, name, price, price_type, visible, draft) values ($1, $2, 100, 'fixed', true, false) returning id`, [ids.bizA, `Thing ${n}`]))[0].id);
  const answers = [];
  for (const id of items) answers.push(await report({ business: ids.bizA, reason: "closed", item: id }, "198.51.100.5"));
  assert.deepEqual(answers.map((a) => a.ok), [true, true, true, true, true, false]);
  assert.equal(answers[5].error, "rate_limited");
});

test("an item report shows up in the admin list with the item's name", async () => {
  await report({ business: ids.bizA, reason: "wrong-info", item: itemA });
  const r = await tx(c, { sub: ids.admin }, async (k) => (await k.query(`select public.admin_reports_query('open') as r`)).rows[0].r);
  const row = r.rows.find((x) => x.item_id === itemA);
  assert.ok(row, JSON.stringify(r));
  assert.equal(row.item_name, "Haircut");
});
