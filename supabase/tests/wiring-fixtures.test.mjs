// Prompt 11.1 / migration 0113: the hooks the groups left, joined. The phone, SanDisk, bread and printing fixtures are saved through
// seller_save_item and read back with prices, tiers, media and spec issues.
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { storedOptions } from "../../shared/src/seller/options.js";
import { phone } from "../../shared/src/contracts/fixtures/phone.js";
import { memoryCard } from "../../shared/src/contracts/fixtures/memoryCard.js";
import { bread } from "../../shared/src/contracts/fixtures/bread.js";
import { printing } from "../../shared/src/contracts/fixtures/printing.js";
import { createDatabase, connect, seedFixtures, tx, sql, ids, asA, withType } from "./db.mjs";

let c;
before(async () => { c = await connect(await createDatabase({ database: "epicmkt_wiring" })); await seedFixtures(c); await sql(c, `update plans set items_limit = 50 where category_id = 'barber'`); });
after(async () => { await c.end(); });
beforeEach(async () => {
  await sql(c, `delete from flash_sales; delete from item_history; delete from items; delete from product_relations`);
  await sql(c, `update businesses set status = 'live', paid_until = now() + interval '30 days'`);
});

const as = (text, params) => tx(c, asA, (k) => sql(k, text, params), { commit: true });
const call = (fn, id, f) => as(`select ${fn}($1::uuid, $2::jsonb) as r`, [id, JSON.stringify(withType(id, f))]).then((r) => r[0].r);
const stored = (spec) => {
  const r = storedOptions({ axes: spec.axes.map((a) => (a.dependsOn ? { ...a, dependsOn: a.dependsOn.axis } : a)),
    variants: spec.variants.map(({ key, id, dimensions, weightGrams, priceTiers, ...v }) => v) });
  assert.ok(r.ok, JSON.stringify(r));
  const tiers = new Map(spec.variants.filter((v) => v.priceTiers).map((v) => [JSON.stringify(v.choice), v.priceTiers]));
  return { axes: r.value.axes, variants: r.value.variants.map(({ key, ...v }) => (tiers.has(JSON.stringify(v.choice)) ? { ...v, priceTiers: tiers.get(JSON.stringify(v.choice)) } : v)) };
};
const fromSpec = (spec, extra = {}) => ({
  name: spec.name, description: spec.description ?? "", section: spec.section ?? "Shop", price_type: spec.priceTiers ? "from" : "fixed", price: spec.variants?.[0]?.price ?? 100,
  price_max: null, sale_price: null, unit: spec.unit ?? null, availability: "available", track_stock: false, stock_count: null, low_stock_threshold: 3, show_stock_count: false,
  brand: spec.brand ?? null, productTypeId: spec.productType,
  options: stored(spec),
  ...(spec.priceTiers ? { priceTiers: spec.priceTiers, priceTierMode: "whole" } : {}), ...extra
});
const item = async (id) => (await sql(c, `select price_min, price_high, has_options, product_type_id, department_id, price_tiers, option_axes from items where id = $1`, [id]))[0];
const variantsOf = (id) => sql(c, `select choice, price, price_tiers from item_variants where item_id = $1 order by sort`, [id]);

test("phone: Black 25,000 and Grey 24,000 are stored, and the list columns follow", async () => {
  const id = await call("seller_save_item", null, fromSpec(phone()));
  const v = await variantsOf(id);
  assert.equal(Number(v.find((x) => x.choice.colour === "grey" && x.choice.storage === "128-gb").price), 24000);
  assert.equal(Number(v.find((x) => x.choice.colour === "black" && x.choice.storage === "128-gb").price), 25000);
  const row = await item(id);
  assert.equal(Number(row.price_min), 24000);
  assert.equal(row.has_options, true);
  assert.equal(row.product_type_id, "phone");
  assert.ok(row.department_id, "the department column follows the type");
});

test("SanDisk: the dependent capacity lists are stored per style", async () => {
  const id = await call("seller_save_item", null, fromSpec(memoryCard()));
  const row = await item(id);
  const cap = row.option_axes.find((a) => a.key === "capacity");
  assert.equal(cap.dependsOn, "style");
  const v = await variantsOf(id);
  const usb = v.filter((x) => x.choice.style === "usb");
  const ssd = v.filter((x) => x.choice.style === "ssd");
  assert.ok(usb.length && ssd.length);
  assert.ok(!usb.some((x) => x.choice.capacity === "2-tb") && ssd.some((x) => x.choice.capacity === "2-tb"));
});

test("bread: weight and kind, and the lowest price is the list price", async () => {
  const id = await call("seller_save_item", null, fromSpec(bread()));
  const row = await item(id);
  assert.equal(Number(row.price_min), Math.min(...(await variantsOf(id)).map((x) => Number(x.price))));
  assert.equal(row.product_type_id, "bread");
});

test("printing: item tiers and the A3 tiers of one combination are both stored", async () => {
  const id = await call("seller_save_item", null, fromSpec(printing()));
  const row = await item(id);
  assert.equal(row.price_tiers.length, 3);
  const a3 = (await variantsOf(id)).find((x) => x.choice.paper === "a3");
  assert.equal(a3.price_tiers.length, 3);
  assert.equal(Number(a3.price_tiers[0].unitPrice), 40);
});

test("publish check: the spec issues come back for a typed item, and an untyped one is untouched", async () => {
  const typed = await call("seller_check_item", null, { ...fromSpec(phone()), publish: true });
  assert.ok(typed.spec, "a typed item carries the spec result");
  assert.ok(Array.isArray(typed.issues));
  const legacy = await call("seller_check_item", null, { name: "Plain", description: "", section: "S", price_type: "fixed", price: 50, availability: "available", track_stock: false, publish: true });
  assert.equal(legacy.ok, true);
  assert.ok(!legacy.issues.some((i) => String(i.code).startsWith("media3d_")));
});

test("seller_check_item reports a 3D view with no poster, as a warning that does not block", async () => {
  const id = await call("seller_save_item", null, fromSpec(phone()));
  await sql(c, `insert into item_media (item_id, business_id, kind, role, path, mime) values ($1, $2, 'model', 'model-glb', $3, 'model/gltf-binary')`, [id, ids.bizA, `${ids.bizA}/${id}/m.glb`]);
  const r = await call("seller_check_item", id, { ...fromSpec(phone()), publish: true });
  const w = r.issues.find((i) => i.code === "media3d_view3d_missing_poster");
  assert.ok(w, JSON.stringify(r.issues));
  assert.equal(w.level, "warning");
});

test("an option value's media must be a photo or video, not a 3D row", async () => {
  const id = await call("seller_save_item", null, fromSpec(phone()));
  const [m] = await sql(c, `insert into item_media (item_id, business_id, kind, role, path, mime) values ($1, $2, 'poster', 'poster', $3, 'image/jpeg') returning id`, [id, ids.bizA, `${ids.bizA}/${id}/p.jpg`]);
  const f = fromSpec(phone());
  f.options.axes[0].values[0].mediaId = m.id;
  await assert.rejects(() => call("seller_save_item", id, f));
});

test("a variant's media must be a photo or video too: a poster, spin frame or model is refused, a photo is accepted", async () => {
  const id = await call("seller_save_item", null, fromSpec(phone()));
  const add = async (kind, role, mime) => (await sql(c, `insert into item_media (item_id, business_id, kind, role, path, mime) values ($1, $2, $3, $4, $5, $6) returning id`, [id, ids.bizA, kind, role, `${ids.bizA}/${id}/${kind}-${Math.random().toString(36).slice(2)}`, mime]))[0].id;
  const withVariantMedia = (mediaId) => { const f = fromSpec(phone()); f.options.variants[0].mediaIds = [mediaId]; return f; };
  for (const [kind, role, mime] of [["poster", "poster", "image/jpeg"], ["spin", "spin-frame", "image/jpeg"], ["model", "model-glb", "model/gltf-binary"]]) {
    const mediaId = await add(kind, role, mime);
    await assert.rejects(() => call("seller_save_item", id, withVariantMedia(mediaId)), undefined, `${kind} must be refused`);
  }
  await call("seller_save_item", id, withVariantMedia(await add("image", "image", "image/jpeg")));
  const [row] = await sql(c, `select cardinality(media_ids) n from item_variants where item_id = $1 order by sort limit 1`, [id]);
  assert.equal(row.n, 1);
});

test("media option ids follow the item: a removed value is dropped from its photos", async () => {
  const id = await call("seller_save_item", null, fromSpec(phone()));
  await sql(c, `insert into item_media (item_id, business_id, kind, role, path, mime, option_ids) values ($1, $2, 'image', 'image', $3, 'image/jpeg', '{grey,black}')`, [id, ids.bizA, `${ids.bizA}/${id}/a.jpg`]);
  const f = fromSpec(phone());
  f.options.axes[0].values = f.options.axes[0].values.filter((v) => v.id !== "grey");
  f.options.variants = f.options.variants.filter((v) => v.choice.colour !== "grey");
  await call("seller_save_item", id, f);
  assert.deepEqual((await sql(c, `select option_ids from item_media where item_id = $1`, [id]))[0].option_ids, ["black"]);
});

test("relations: a missing target is refused, and removing a type removes its relations", async () => {
  await assert.rejects(() => sql(c, `insert into product_relations (from_kind, from_id, to_kind, to_id) values ('type', 'phone', 'type', 'no-such-type')`), /relation_target_missing/);
  await sql(c, `insert into product_types (id, slug, name) values ('tmp-type', 'tmp-type', 'Tmp')`);
  await sql(c, `insert into product_relations (from_kind, from_id, to_kind, to_id) values ('type', 'phone', 'type', 'tmp-type')`);
  await sql(c, `delete from product_types where id = 'tmp-type'`);
  assert.equal((await sql(c, `select count(*)::int as n from product_relations`))[0].n, 0);
});

test("a legacy item (no type, no options) saves and reads exactly as before", async () => {
  // An item from before types were required: made with a type, then put back to the old no-type state (editing it must not force one).
  const fields = { name: "Plain", description: "", section: "S", price_type: "fixed", price: 50, price_max: null, sale_price: null, unit: null, availability: "available", track_stock: false, stock_count: null, low_stock_threshold: 3, show_stock_count: false };
  const id = await call("seller_save_item", null, fields);
  await sql(c, `update items set product_type_id = null where id = $1`, [id]);
  await call("seller_save_item", id, fields);
  const row = await item(id);
  assert.equal(row.has_options, false); assert.equal(row.product_type_id, null);
});

// Task 7: the media kind rule holds for every non-photo kind, on a value's mediaId and on a combination's mediaIds,
// and a photo or a video is still accepted in both places.
const MEDIA_KINDS = [
  ["poster", "poster", "image/jpeg"],
  ["model", "model-glb", "model/gltf-binary"],
  ["spin", "spin-frame", "image/jpeg"],
  ["extra", "extra-image", "image/jpeg"],
];
const addMedia = async (id, kind, role, mime) => {
  const [m] = await sql(c, `insert into item_media (item_id, business_id, kind, role, path, mime) values ($1, $2, $3, $4, $5, $6) returning id`,
    [id, ids.bizA, kind, role, `${ids.bizA}/${id}/${kind}-${Math.random().toString(36).slice(2)}`, mime]);
  return m.id;
};
const errorOf = (p) => p.then(() => null, (e) => String(e?.message ?? e));

for (const [kind, role, mime] of MEDIA_KINDS) {
  test(`option media: a ${kind} row is refused as a value's mediaId (invalid_options) and as a combination's mediaIds (invalid_variant)`, async () => {
    const id = await call("seller_save_item", null, fromSpec(phone()));
    const mediaId = await addMedia(id, kind, role, mime);

    const asValue = fromSpec(phone());
    asValue.options.axes[0].values[0].mediaId = mediaId;
    assert.match(await errorOf(call("seller_save_item", id, asValue)) ?? "accepted", /invalid_options/);

    const asVariant = fromSpec(phone());
    asVariant.options.variants[0].mediaIds = [mediaId];
    assert.match(await errorOf(call("seller_save_item", id, asVariant)) ?? "accepted", /invalid_variant/);
  });
}

test("option media: a photo and a video are accepted as a value's mediaId and as a combination's mediaIds", async () => {
  const id = await call("seller_save_item", null, fromSpec(phone()));
  const photo = await addMedia(id, "image", "image", "image/jpeg");
  const video = await addMedia(id, "video", "video", "video/mp4");
  const f = fromSpec(phone());
  f.options.axes[0].values[0].mediaId = photo;
  f.options.variants[0].mediaIds = [video];
  await call("seller_save_item", id, f);
  const [row] = await sql(c, `select option_axes #>> '{0,values,0,mediaId}' as value_media from items where id = $1`, [id]);
  assert.equal(row.value_media, photo);
  assert.deepEqual((await sql(c, `select media_ids from item_variants where item_id = $1 order by sort limit 1`, [id]))[0].media_ids, [video]);
});

test("supabase/diagnose-option-media.sql lists option pictures that are not a photo or a video, and nothing else", async () => {
  const diagnose = readFileSync(new URL("../diagnose-option-media.sql", import.meta.url), "utf8");
  const id = await call("seller_save_item", null, fromSpec(phone()));
  const photo = await addMedia(id, "image", "image", "image/jpeg");
  const f = fromSpec(phone());
  f.options.axes[0].values[0].mediaId = photo;
  f.options.variants[0].mediaIds = [photo];
  await call("seller_save_item", id, f);
  assert.equal((await sql(c, diagnose)).length, 0, "a photo is fine");

  // An old row, written straight to the tables the way data from before migration 0113 could look.
  const poster = await addMedia(id, "poster", "poster", "image/jpeg");
  await sql(c, `update items set option_axes = jsonb_set(option_axes, '{0,values,0,mediaId}', to_jsonb($2::text)) where id = $1`, [id, poster]);
  await sql(c, `update item_variants set media_ids = array[$2::uuid] where id = (select id from item_variants where item_id = $1 order by sort limit 1)`, [id, poster]);
  const rows = await sql(c, diagnose);
  assert.deepEqual(rows.map((r) => [r.place, r.media_kind]).sort(), [["combination", "poster"], ["value", "poster"]]);
  assert.ok(rows.every((r) => r.item_id === id && r.media_id === poster));
});

// Task 9: the exact answer shape of seller_check_item. seller/src/api/mock.js returns the same keys (seller/src/api/checkItem.parity.test.jsx
// pins the other side), so the editor reads both the same way.
test("seller_check_item: the answer shape when publish is asked, with a blocker, and the plain shape when it is not", async () => {
  const bare = { ...fromSpec(phone()), specs: [], brand: null };
  delete bare.options;
  const asked = await call("seller_check_item", null, { ...bare, publish: true });
  assert.deepEqual(Object.keys(asked).sort(), ["issues", "ok", "spec"]);
  assert.deepEqual(Object.keys(asked.spec).sort(), ["blockers", "canPublish", "canSave", "grandfathered", "score", "warnings"].sort());
  assert.equal(asked.ok, asked.spec.canPublish);
  if (asked.spec.blockers.length) {
    const i = asked.issues.find((x) => String(x.code).startsWith("spec_"));
    assert.ok(i, JSON.stringify(asked.issues));
    assert.deepEqual(Object.keys(i).sort(), ["code", "key", "label", "level", "message"]);
    assert.equal(asked.ok, false);
  }
  const notBlocking = await call("seller_check_item", null, { ...bare, publish: false });
  assert.equal(notBlocking.issues.some((x) => String(x.code).startsWith("spec_")), false, "publish:false never adds spec blockers to issues");
  assert.ok(notBlocking.spec);
  const plain = await call("seller_check_item", null, bare);
  assert.deepEqual(Object.keys(plain).sort(), ["issues", "ok"]);
});

// Task 8 (migration 0174): the multi-select Show can skip what the publish gate refuses.
const bulk = (action, ids, args) => as(`select seller_bulk_items($1::text, $2::uuid[], $3::jsonb) as r`, [action, ids, JSON.stringify(args)]).then((r) => r[0].r);
const bulkPair = async () => {
  // An item the gate lets through: the explicit "other" type has no required rows (an untyped item can no longer go live).
  const good = await call("seller_save_item", null, fromSpec(phone()));
  await sql(c, `update items set product_type_id = 'other' where id = $1`, [good]);
  const bare = { ...fromSpec(phone()), name: "Phone with no details", specs: [], brand: null };
  delete bare.options;
  const blocked = await call("seller_save_item", null, bare);
  return { good, blocked };
};
const state = (id) => sql(c, `select visible, draft from items where id = $1`, [id]).then((r) => r[0]);

test("seller_bulk_items('show') with skipBlocked publishes the items that pass and reports the one the gate refuses", async () => {
  const { good, blocked } = await bulkPair();
  assert.equal((await state(blocked)).draft, true, "the typed item with no details is a draft");
  const r = await bulk("show", [good, blocked], { skipBlocked: true });
  assert.equal(r.affected, 1);
  assert.equal(r.skipped, 1, "skipped counts the blocked item");
  assert.equal(r.blocked.length, 1);
  assert.equal(r.blocked[0].id, blocked);
  assert.ok(r.blocked[0].blockers.length > 0);
  assert.deepEqual(Object.keys(r.blocked[0].blockers[0]).filter((k) => ["key", "label", "message"].includes(k)).sort(), ["key", "label", "message"]);
  assert.deepEqual(await state(good), { visible: true, draft: false });
  assert.deepEqual(await state(blocked), { visible: false, draft: true });
});

test("seller_bulk_items('show') without skipBlocked stays all-or-nothing and raises publish_blocked (the editor and single Show rely on it)", async () => {
  const { good, blocked } = await bulkPair();
  await assert.rejects(bulk("show", [good, blocked], {}), /publish_blocked/);
  assert.deepEqual(await state(good), { visible: false, draft: true }, "nothing was published");
  assert.deepEqual(await state(blocked), { visible: false, draft: true });
});

test("seller_bulk_items('show') with skipBlocked and nothing blocked answers { affected, skipped, blocked: [] }, and other actions never add `blocked`", async () => {
  const { good } = await bulkPair();
  const shown = await bulk("show", [good], { skipBlocked: true });
  assert.deepEqual(shown, { affected: 1, skipped: 0, blocked: [] });
  const hidden = await bulk("hide", [good], { skipBlocked: true });
  assert.deepEqual(hidden, { affected: 1, skipped: 0 });
});
