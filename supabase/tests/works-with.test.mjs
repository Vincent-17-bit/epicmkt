import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { WORKS_WITH_TYPES } from "../../shared/src/item/worksWithTypes.js";
import { createDatabase, connect, seedFixtures, tx, sql, rejects, asA, asB, asAdmin, ids } from "./db.mjs";

let c;
before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_test_works_with" }));
  await seedFixtures(c);
  await c.query("update public.businesses set paid_until = now() + interval '30 days'");
  await c.query("update public.plans set items_limit = 50");
  await c.query("update public.admins set role = 'owner', email = 'admin@test' where user_id = $1", [ids.admin]);
});
after(async () => { await c?.end(); });

const mine = (who, text, params) => tx(c, who, (k) => sql(k, text, params), { commit: true });
const saveType = (id, extras) => mine(asAdmin, `select admin_save_product_type($1, $2::jsonb) as r`, [id, JSON.stringify({ name: id, extras })]).then((r) => r[0].r);
const item = async (typeId) => {
  const r = await mine(asA, `select seller_save_item(null, $1::jsonb) as id`, [JSON.stringify({ name: "Smart bulb", price_type: "fixed", price: 900, availability: "available", productTypeId: typeId })]);
  await sql(c, `update items set draft = false, visible = true where id = $1`, [r[0].id]);
  return r[0].id;
};
const page = (id, p) => mine(asA, `select seller_set_item_page($1, $2::jsonb) as r`, [id, JSON.stringify(p)]).then((r) => r[0].r);
const valid = async (w) => (await sql(c, `select item_works_with_valid($1::jsonb) as ok`, [w === null ? null : JSON.stringify(w)]))[0].ok;
const ww = { label: "Alexa", note: "Add voice control", partner: { name: "Alexa device", required: true }, result: "Alexa, turn on the lights", fits: ["Echo Dot"] };

test("item_works_with_valid accepts the shape and refuses everything else", async () => {
  assert.equal(await valid(null), true);
  assert.equal(await valid(ww), true);
  assert.equal(await valid({ partner: { name: "Alexa device", required: false } }), true);
  assert.equal(await valid({ fits: ["Toyota Axio 2014"] }), true);
  const bad = [{}, { label: "x" }, { fits: [] }, { fits: [""] }, { fits: [1] }, { fits: Array(31).fill("a") }, { fits: ["a".repeat(41)] },
    { partner: { name: "", required: true } }, { partner: { name: "a".repeat(61), required: true } }, { partner: { name: "x" } }, { partner: { name: "x", required: "yes" } },
    { partner: { name: "x", required: true, photo: "p" } }, { partner: { name: "x", required: true }, label: "a".repeat(41) },
    { partner: { name: "x", required: true }, note: "a".repeat(141) }, { partner: { name: "x", required: true }, result: "a".repeat(121) },
    { partner: { name: "x", required: true }, colour: "red" }, { partner: { name: "x", required: true }, label: 5 }, []];
  for (const b of bad) assert.equal(await valid(b), false, JSON.stringify(b));
  assert.equal(await valid({ partner: { name: "x", required: true }, fits: Array(30).fill("a") }), true);
});

test("a seller sets, reads and clears it on a switched-on type; a switched-off type says feature_off", async () => {
  await saveType("ww-on", { worksWith: { enabled: true, partners: ["Alexa device", "Google Home"] } });
  await saveType("ww-off", { worksWith: { enabled: false, partners: [] } });
  const id = await item("ww-on");
  assert.deepEqual((await page(id, { worksWith: ww })).worksWith, ww);
  assert.deepEqual((await sql(c, `select works_with from public_items where id = $1`, [id]))[0].works_with, ww);
  await rejects(c, asA, `select seller_set_item_page($1, $2::jsonb)`, [id, JSON.stringify({ worksWith: { fits: [] } })], /invalid_works_with/);
  await rejects(c, asB, `select seller_set_item_page($1, $2::jsonb)`, [id, JSON.stringify({ worksWith: ww })], /item_not_found/);
  assert.equal((await page(id, { worksWith: null })).worksWith, null);
  assert.equal((await sql(c, `select works_with from public_items where id = $1`, [id]))[0].works_with, null);

  const off = await item("ww-off");
  await rejects(c, asA, `select seller_set_item_page($1, $2::jsonb)`, [off, JSON.stringify({ worksWith: ww })], /feature_off/);
  assert.equal((await page(off, { worksWith: null })).worksWith, null);
  const other = await item("other");
  await rejects(c, asA, `select seller_set_item_page($1, $2::jsonb)`, [other, JSON.stringify({ worksWith: ww })], /feature_off/);
});

test("switching a type off later leaves the stored block showing, and the page save keeps the other sections", async () => {
  await saveType("ww-later", { worksWith: { enabled: true, partners: [] } });
  const id = await item("ww-later");
  await page(id, { worksWith: ww, notices: [{ tone: "info", title: "Note", text: "Mains powered" }] });
  await saveType("ww-later", { worksWith: { enabled: false, partners: [] } });
  const [row] = await sql(c, `select works_with, notices from public_items where id = $1`, [id]);
  assert.deepEqual(row.works_with, ww);
  assert.equal(row.notices.length, 1);
  await rejects(c, asA, `select seller_set_item_page($1, $2::jsonb)`, [id, JSON.stringify({ worksWith: ww })], /feature_off/);
  assert.deepEqual((await page(id, { notices: [] })).worksWith, ww);
});

test("the admin save validates extras.worksWith, keeps it on later saves, and seller_product_types hands out the partners", async () => {
  for (const bad of [{ enabled: "yes" }, { partners: ["x"] }, { enabled: true, partners: "x" }, { enabled: true, partners: [1] }, { enabled: true, partners: [""] },
    { enabled: true, partners: Array(13).fill("a") }, { enabled: true, partners: ["a".repeat(41)] }, { enabled: true, colour: 1 }, []]) {
    await rejects(c, asAdmin, `select admin_save_product_type($1, $2::jsonb)`, ["ww-bad", JSON.stringify({ name: "Bad", extras: { worksWith: bad } })], /invalid_works_with/);
  }
  const saved = await saveType("ww-keep", { worksWith: { enabled: true, partners: [" Google Home ", "Alexa device", "Alexa device"] } });
  assert.deepEqual(saved.extras.worksWith, { enabled: true, partners: ["Alexa device", "Google Home"] });
  const again = await mine(asAdmin, `select admin_save_product_type($1, $2::jsonb) as r`, ["ww-keep", JSON.stringify({ name: "Renamed" })]).then((r) => r[0].r);
  assert.equal(again.extras.worksWith.enabled, true);
  const types = (await mine(asA, `select seller_product_types() as r`))[0].r.types;
  assert.deepEqual(types.find((t) => t.id === "ww-keep").worksWith, { partners: ["Alexa device", "Google Home"] });
  assert.equal("worksWith" in types.find((t) => t.id === "ww-off"), false);
  assert.equal("worksWith" in types.find((t) => t.id === "other"), false);
});

test("the seed switches on compatibility types and leaves the rest", async () => {
  const rows = await sql(c, `select id, extras -> 'worksWith' as w from product_types where id in ('led-bulb', 'phone-case', 'ink-toner', 'tyre', 'tv', 'laptop-charger', 'other')`);
  const by = Object.fromEntries(rows.map((r) => [r.id, r.w]));
  for (const id of ["led-bulb", "phone-case", "ink-toner", "tyre", "tv", "laptop-charger"]) if (id in by) assert.equal(by[id].enabled, true, id);
  assert.equal(by.other ?? null, null);
});

test("admin_clear_item_works_with: staff only, needs a reason, clears and audits", async () => {
  await saveType("ww-mod", { worksWith: { enabled: true, partners: [] } });
  const id = await item("ww-mod");
  await page(id, { worksWith: ww });
  await rejects(c, asA, `select admin_clear_item_works_with($1, 'Misleading claim')`, [id], /forbidden/);
  await rejects(c, asAdmin, `select admin_clear_item_works_with($1, '')`, [id], /reason_required/);
  await rejects(c, asAdmin, `select admin_clear_item_works_with($1, '  ')`, [id], /reason_required/);
  await rejects(c, asAdmin, `select admin_clear_item_works_with($1, 'Misleading claim')`, [crypto.randomUUID()], /not_found/);
  const r = await mine(asAdmin, `select admin_clear_item_works_with($1, 'Misleading claim') as r`, [id]).then((x) => x[0].r);
  assert.deepEqual(r, { id, cleared: true });
  const rows = await mine(asAdmin, `select admin_catalog_query($1, 'all', null, 200, 0) as r`, ["Smart bulb"]).then((x) => x[0].r.rows);
  assert.equal(rows.find((x) => x.id === id).has_works_with, false);
  const kept = await item("ww-mod");
  await page(kept, { worksWith: ww });
  const rows2 = await mine(asAdmin, `select admin_catalog_query($1, 'all', null, 200, 0) as r`, ["Smart bulb"]).then((x) => x[0].r.rows);
  assert.equal(rows2.find((x) => x.id === kept).has_works_with, true);
  assert.equal((await sql(c, `select works_with from items where id = $1`, [id]))[0].works_with, null);
  const [log] = await sql(c, `select action, target_id, reason, before from audit_log where action = 'item.works_with_clear' and target_id = $1`, [id]);
  assert.equal(log.reason, "Misleading claim");
  assert.deepEqual(log.before.works_with, ww);
  const again = await mine(asAdmin, `select admin_clear_item_works_with($1, 'Misleading claim') as r`, [id]).then((x) => x[0].r);
  assert.equal(again.cleared, false);
});

test("every type in the shared map is switched on with its own suggestions", async () => {
  const rows = await sql(c, `select id, extras -> 'worksWith' as w from product_types where id = any($1)`, [Object.keys(WORKS_WITH_TYPES)]);
  assert.ok(rows.length >= 1);
  for (const r of rows) assert.deepEqual(r.w, { enabled: true, partners: WORKS_WITH_TYPES[r.id] }, r.id);
  const v = await sql(c, `select type_id, body -> 'extras' -> 'worksWith' as w from product_type_versions where type_id = any($1)`, [Object.keys(WORKS_WITH_TYPES)]);
  for (const r of v) assert.deepEqual(r.w, { enabled: true, partners: WORKS_WITH_TYPES[r.type_id] }, r.type_id);
});

// ---- the other product's picture (migration 0228) ----
const extraPicture = async (itemId) => {
  const path = `${ids.bizA}/${itemId}/${crypto.randomUUID()}`;
  const [r] = await mine({ role: "service_role" }, `select attach_item_media3d($1, 'extra-image', $2, 'image/jpeg', 800, 800, 1000) as id`, [itemId, path]);
  return { id: r.id, path };
};
const mediaCount = async (id) => (await sql(c, `select count(*)::int as n from item_media where id = $1`, [id]))[0].n;
const withPicture = (image) => ({ ...ww, partner: { ...ww.partner, image } });
const shown = async (id) => (await sql(c, `select works_with from public_items where id = $1`, [id]))[0].works_with;

test("the other product's picture: stored as this item's own media id, shown to buyers as its path, deleted when unused", async () => {
  await saveType("ww-photo", { worksWith: { enabled: true, partners: [] } });
  const id = await item("ww-photo");
  const first = await extraPicture(id);
  assert.equal((await page(id, { worksWith: withPicture(first.id) })).worksWith.partner.image, first.id);
  assert.deepEqual(await shown(id), withPicture(first.path));
  assert.equal(await mediaCount(first.id), 1, "a picture in use is kept");
  await page(id, { notices: [] });
  assert.equal(await mediaCount(first.id), 1, "saving another section keeps it");

  const second = await extraPicture(id);
  await page(id, { worksWith: withPicture(second.id) });
  assert.equal(await mediaCount(first.id), 0, "the replaced picture is deleted");
  await page(id, { worksWith: ww });
  assert.equal(await mediaCount(second.id), 0, "a removed picture is deleted");
  assert.deepEqual(await shown(id), ww);
});

test("the picture of another item, an address or a missing id is refused, and a lost file shows the plain block", async () => {
  await saveType("ww-photo2", { worksWith: { enabled: true, partners: [] } });
  const mineId = await item("ww-photo2");
  const otherId = await item("ww-photo2");
  const theirs = await extraPicture(otherId);
  for (const image of [theirs.id, crypto.randomUUID(), "https://evil.example/x.png", `${ids.bizB}/x`, "", 5, null]) {
    await rejects(c, asA, `select seller_set_item_page($1, $2::jsonb)`, [mineId, JSON.stringify({ worksWith: withPicture(image) })], /invalid_works_with/);
  }
  const own = await extraPicture(mineId);
  await page(mineId, { worksWith: withPicture(own.id) });
  await sql(c, `delete from item_media where id = $1`, [own.id]);
  assert.deepEqual(await shown(mineId), ww);
});

test("clearing Works with as staff deletes its picture", async () => {
  await saveType("ww-photo3", { worksWith: { enabled: true, partners: [] } });
  const id = await item("ww-photo3");
  const pic = await extraPicture(id);
  await page(id, { worksWith: withPicture(pic.id) });
  await mine(asAdmin, `select admin_clear_item_works_with($1, 'Misleading picture')`, [id]);
  assert.equal(await mediaCount(pic.id), 0);
  assert.equal((await sql(c, `select count(*)::int as n from media_gc where public_id = $1`, [pic.path]))[0].n, 1);
});

test("migration 0228 can be run a second time", async () => {
  const { readFileSync } = await import("node:fs");
  await c.query(readFileSync(new URL("../migrations/0228_works_with_photo.sql", import.meta.url), "utf8"));
  assert.equal(await valid(withPicture(crypto.randomUUID())), true);
});
