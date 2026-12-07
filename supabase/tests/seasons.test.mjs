import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { asA, asAdmin, asB, connect, createDatabase, ids, rejects, seedFixtures, sql, tx } from "./db.mjs";

let c;
before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_seasons" }));
  await seedFixtures(c);
  await sql(c, `update public.businesses set paid_until = now() + interval '30 days', status = 'live'`);
  await sql(c, `update plans set items_limit = 600 where category_id = 'barber'`);
  await sql(c, `insert into product_types (id, slug, name, kind, category_ids, restricted_to, quantity_mode, axes, spec_rows, active, extras)
    values ('test-pan', 'test-pan', 'Test pan', 'good', '{}', '{}', 'units', '[]', '[]', true, '{}') on conflict (id) do nothing`);
});
after(async () => c?.end());
beforeEach(async () => { await sql(c, `delete from season_items; update seasons set enabled = false`); });

const live = () => sql(c, `select season_live() as r`).then((r) => r[0].r);
const save = (id, { enabled = true, starts = "2000-01-01", ends = "2999-01-01", name = "Test season" } = {}, who = asAdmin) =>
  tx(c, who, (k) => sql(k, `select admin_season_save($1, $2, 'Head', 'Sub', $3::date, $4::date, $5, 'testing seasons') as r`, [id, name, starts, ends, enabled]), { commit: true }).then((r) => r[0].r);
const newItem = () => tx(c, asA, (k) => sql(k, `select seller_save_item(null, $1::jsonb) as id`, [JSON.stringify({ name: "Chapati pan", price_type: "fixed", price: "400", availability: "available", productTypeId: "test-pan" })]), { commit: true }).then((r) => r[0].id);
const tie = (id, tagged, title = null, note = null, who = asA) => tx(c, who, (k) => sql(k, `select seller_set_item_season($1::uuid, $2, $3, $4) as r`, [id, tagged, title, note]), { commit: true }).then((r) => r[0].r);

test("by default no season is live and the site is the normal site", async () => {
  assert.equal(await live(), null);
  assert.equal((await sql(c, `select count(*)::int as n from season_picks()`))[0].n, 0);
});

test("the admin switches a season on and it is live; two seasons cannot overlap, but later ones can be scheduled ahead", async () => {
  await save("christmas");
  assert.equal((await live()).id, "christmas");
  await rejects(c, asAdmin, `select admin_season_save('easter', 'Easter', 'h', 's', '2000-06-01', '2999-06-01', true, 'testing seasons')`, [], /season_overlap/);
  await save("easter", { starts: "3000-04-01", ends: "3000-04-06" });
  assert.equal((await live()).id, "christmas");
  const list = (await tx(c, asAdmin, (k) => sql(k, `select admin_seasons() as r`)))[0].r;
  assert.equal(list.filter((s) => s.enabled).length, 2);
});

test("a shop sets its own start and end for an item and it starts and ends by itself", async () => {
  const id = await newItem();
  await sql(c, `update items set visible = true, draft = false where id = $1`, [id]);
  await save("christmas", { starts: "2000-01-01", ends: "2999-01-01" });
  const win = (from, until) => tx(c, asA, (k) => sql(k, `select seller_set_item_season($1::uuid, true, 'Free tree', null, $2::date, $3::date) as r`, [id, from, until]), { commit: true }).then((r) => r[0].r);
  await rejects(c, asA, `select seller_set_item_season($1::uuid, true, null, null, '2500-01-01', null)`, [id], /invalid_item_window/);
  await rejects(c, asA, `select seller_set_item_season($1::uuid, true, null, null, '2500-02-01', '2500-01-01')`, [id], /invalid_item_window/);
  await rejects(c, asA, `select seller_set_item_season($1::uuid, true, null, null, '1999-01-01', '2500-01-01')`, [id], /invalid_item_window/);
  const later = await win("2500-01-01", "2500-02-01");
  assert.equal(later.from, "2500-01-01");
  assert.equal((await sql(c, `select count(*)::int as n from season_picks()`))[0].n, 0);
  assert.equal((await sql(c, `select season_item($1) as r`, [id]))[0].r, null);
  await win(null, null);
  assert.equal((await sql(c, `select count(*)::int as n from season_picks()`))[0].n, 1);
  await sql(c, `update season_items set starts_on = current_date - 5, ends_on = current_date - 1`);
  assert.equal((await sql(c, `select count(*)::int as n from season_picks()`))[0].n, 0);
  await live();
  assert.equal((await sql(c, `select count(*)::int as n from season_items`))[0].n, 0);
});

test("a shop can prepare items for a season that is scheduled but has not started", async () => {
  const id = await newItem();
  await save("easter", { starts: "2900-04-01", ends: "2900-04-06" });
  assert.equal(await live(), null);
  const r = await tie(id, true, "Free egg basket");
  assert.equal(r.tagged, true);
  assert.equal(r.season.id, "easter");
  assert.equal((await sql(c, `select count(*)::int as n from season_picks()`))[0].n, 0);
});

test("outside its dates a season is not live even when switched on", async () => {
  await save("christmas", { starts: "2999-01-01", ends: "2999-02-01" });
  assert.equal(await live(), null);
});

test("a shop ties an item with a gift; the buyer side sees it only while live", async () => {
  const id = await newItem();
  await sql(c, `update items set visible = true, draft = false where id = $1`, [id]);
  await rejects(c, asA, `select seller_set_item_season($1::uuid, true, null, null)`, [id], /no_live_season/);
  await save("christmas");
  const r = await tie(id, true, "  Free Christmas tree ", "Buy 2 pans");
  assert.equal(r.tagged, true);
  assert.equal(r.giftTitle, "Free Christmas tree");
  assert.deepEqual((await sql(c, `select item_id, gift_title from season_picks()`)).map((x) => x.gift_title), ["Free Christmas tree"]);
  assert.equal((await sql(c, `select season_item($1) as r`, [id]))[0].r.giftNote, "Buy 2 pans");
  assert.equal((await sql(c, `select season_tied_shop($1) as r`, [ids.bizA]))[0].r, true);
  assert.equal((await tie(id, false)).tagged, false);
  assert.equal((await sql(c, `select season_item($1) as r`, [id]))[0].r, null);
});

test("when the season ends or goes back to default every tie is dropped and the item is normal", async () => {
  const id = await newItem();
  await sql(c, `update items set visible = true, draft = false where id = $1`, [id]);
  await save("christmas");
  await tie(id, true, "Free tree");
  await sql(c, `update seasons set ends_on = current_date - 3, starts_on = current_date - 30 where id = 'christmas'`);
  assert.equal(await live(), null);
  assert.equal((await sql(c, `select count(*)::int as n from season_items`))[0].n, 0);
  await save("christmas");
  await tie(id, true).catch(() => {});
  await tx(c, asAdmin, (k) => sql(k, `select admin_season_default('back to normal now') as r`), { commit: true });
  assert.equal(await live(), null);
  assert.equal((await sql(c, `select count(*)::int as n from season_items`))[0].n, 0);
});

test("another shop cannot tie someone else's item, and bad input is refused", async () => {
  const id = await newItem();
  await save("christmas");
  await rejects(c, asB, `select seller_set_item_season($1::uuid, true, null, null)`, [id], /item_not_found/);
  await rejects(c, asA, `select seller_set_item_season($1::uuid, true, 'x', null)`, [id], /invalid_gift_title/);
  await rejects(c, asA, `select seller_set_item_season($1::uuid, true, 'Free tree', $2)`, [id, "x".repeat(161)], /invalid_gift_note/);
});

test("only the owner changes seasons, and dates and names are checked", async () => {
  await rejects(c, asA, `select admin_season_save('christmas', 'Name', 'h', 's', '2026-12-01', '2027-01-05', true, 'testing seasons')`, [], /forbidden/);
  await rejects(c, asAdmin, `select admin_season_save('christmas', 'Name', 'h', 's', '2027-01-05', '2026-12-01', true, 'testing seasons')`, [], /invalid_dates/);
  await rejects(c, asAdmin, `select admin_season_save('nope', 'Name', 'h', 's', '2026-12-01', '2027-01-05', true, 'testing seasons')`, [], /unknown_season/);
  await rejects(c, asAdmin, `select admin_season_save('christmas', 'Name', 'h', 's', '2026-12-01', '2027-01-05', true, 'x')`, [], /reason_required/);
});
