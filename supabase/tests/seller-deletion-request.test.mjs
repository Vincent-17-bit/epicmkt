import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, connect, seedFixtures, tx, sql, rejects, ids, asA, asB, asAdmin } from "./db.mjs";

// 0169: deleting an account is a request. The shop is hidden at once, admin decides, the seller can cancel, silence expires after 14 days.
let c;
const SUPPORT = "00000000-0000-0000-0000-0000000000d3";
const asSupport = { sub: SUPPORT };
const item = "20000000-0000-0000-0000-0000000000f1";
const call = (who, text, params = []) => tx(c, who, async (k) => (await sql(k, text, params))[0].r, { commit: true });
const status = async (id = ids.bizA) => (await sql(c, `select status, deleted_at, deletion_prev_status from businesses where id = '${id}'`))[0];
const visible = async () => (await tx(c, { role: "anon" }, (k) => sql(k, `select id from public_items where id = '${item}'`), { commit: false })).length;
const pending = () => sql(c, `select id, status from change_requests where business_id = '${ids.bizA}' and field = 'deletion' order by created_at desc`);

before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_test_0169" }));
  await seedFixtures(c);
  await sql(c, `
    insert into auth.users (id, email) values ('${SUPPORT}', 'support@test');
    insert into public.admins (user_id, role, email) values ('${SUPPORT}', 'support', 'support@test');
    update public.admins set role = 'owner', email = 'owner@test' where user_id = '${ids.admin}';
    update businesses set paid_until = now() + interval '30 days' where id in ('${ids.bizA}', '${ids.bizB}');
    insert into items (id, business_id, name, price, price_type) values ('${item}', '${ids.bizA}', 'Chocolate cake', 1800, 'fixed');
  `);
});
after(async () => { await c.end(); });

test("a request needs the exact name, hides the shop at once and deletes nothing", async () => {
  assert.equal(await visible(), 1, "the item is public before the request");
  await rejects(c, asA, `select seller_request_deletion('wrong name')`, [], /name_mismatch/);
  assert.equal((await status()).status, "live");
  await call(asA, `select seller_request_deletion('shop a') as r`);
  const s = await status();
  assert.deepEqual([s.status, s.deleted_at, s.deletion_prev_status], ["deletion_requested", null, "live"]);
  assert.equal(await visible(), 0, "the item left the public view");
  assert.equal((await pending()).length, 1);
  await rejects(c, asA, `select seller_request_deletion('shop a')`, [], /already_requested/);
  const [log] = await sql(c, `select actor_role from audit_log where business_id = '${ids.bizA}' and action = 'deletion_requested'`);
  assert.equal(log.actor_role, "seller");
});

test("the seller can cancel: the shop comes back as it was", async () => {
  await call(asA, `select seller_cancel_deletion() as r`);
  assert.equal((await status()).status, "live");
  assert.equal(await visible(), 1);
  assert.equal((await pending())[0].status, "cancelled");
  await rejects(c, asA, `select seller_cancel_deletion()`, [], /nothing_to_cancel/);
  await rejects(c, asB, `select seller_cancel_deletion()`, [], /nothing_to_cancel/);
});

test("admin declining needs a reason, restores the shop and tells the seller; support cannot decide", async () => {
  await call(asA, `select seller_request_deletion('Shop A') as r`);
  const [{ id }] = await pending();
  await rejects(c, asSupport, `select admin_decide_change_request('${id}', false, 'because of reasons')`, [], /forbidden/);
  await rejects(c, asAdmin, `select admin_decide_change_request('${id}', false, 'no')`, [], /reason_required/);
  assert.equal((await status()).status, "deletion_requested");
  assert.equal(await call(asAdmin, `select admin_decide_change_request('${id}', false, 'You still have an open flag to answer') as r`), true);
  assert.equal((await status()).status, "live");
  assert.equal(await visible(), 1);
  await rejects(c, asAdmin, `select admin_decide_change_request('${id}', true, null)`, [], /already_decided/);
  const [a] = await sql(c, `select action, actor_role from audit_log where entity_id = '${id}' order by id desc limit 1`);
  assert.deepEqual([a.action, a.actor_role], ["deletion_declined", "admin"]);
});

test("admin approving moves the shop to the recycle bin; it stays hidden", async () => {
  await call(asA, `select seller_request_deletion('Shop A') as r`);
  const [{ id }] = await pending();
  await call(asAdmin, `select admin_decide_change_request('${id}', true, null) as r`);
  const s = await status();
  assert.equal(s.status, "deleted");
  assert.ok(s.deleted_at);
  assert.equal(await visible(), 0);
  const [a] = await sql(c, `select action from audit_log where entity_id = '${id}' order by id desc limit 1`);
  assert.equal(a.action, "deletion_approved");
});

test("other change requests still go through the old decision path", async () => {
  const [{ id }] = await sql(c, `insert into change_requests (business_id, field, old_value, new_value) values ('${ids.bizB}', 'phone', '+254722345678', '+254700000009') returning id`);
  await call(asAdmin, `select admin_decide_change_request('${id}', true, null) as r`);
  assert.equal((await sql(c, `select phone from businesses where id = '${ids.bizB}'`))[0].phone, "+254700000009");
});

test("an unanswered request is approved after 14 days, by the system, and not before", async () => {
  await sql(c, `update businesses set status = 'live', deleted_at = null where id = '${ids.bizA}'`);
  await call(asA, `select seller_request_deletion('Shop A') as r`);
  const [{ id }] = await pending();
  await sql(c, `update change_requests set created_at = now() - interval '13 days' where id = '${id}'`);
  assert.equal((await sql(c, `select deletion_requests_expire() as r`))[0].r, 0);
  assert.equal((await status()).status, "deletion_requested");
  await sql(c, `update change_requests set created_at = now() - interval '15 days' where id = '${id}'`);
  assert.equal((await sql(c, `select deletion_requests_expire() as r`))[0].r, 1);
  assert.equal((await status()).status, "deleted");
  const [a] = await sql(c, `select action, actor_role, data from audit_log where entity_id = '${id}' order by id desc limit 1`);
  assert.deepEqual([a.action, a.actor_role, a.data.auto], ["deletion_approved", "system", true]);
});
