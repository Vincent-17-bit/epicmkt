import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, connect, seedFixtures, tx, sql, rejects, ids, asA, asAdmin } from "./db.mjs";

// 0172: legal documents (versioned, per locale and region), site FAQs and support contacts. Owner only, audited, with a reason.
let c;
const SUPPORT = "00000000-0000-0000-0000-0000000000d4";
const asSupport = { sub: SUPPORT };
const anon = { role: "anon" };
const call = (who, text, params = []) => tx(c, who, async (k) => (await sql(k, text, params))[0].r, { commit: true });
const REASON = "Updated for the new launch";
const BODY = "## Section\n\nThis is the body of a document that is long enough to be accepted.";

before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_test_0172" }));
  await seedFixtures(c);
  await sql(c, `insert into auth.users (id, email) values ('${SUPPORT}', 'support4@test');
                insert into public.admins (user_id, role, email) values ('${SUPPORT}', 'support', 'support4@test');
                update public.admins set role = 'owner', email = 'owner4@test' where user_id = '${ids.admin}';`);
});
after(async () => { await c.end(); });

test("today's Terms, Privacy and FAQ text is seeded, and the application form's legal_docs follows it", async () => {
  for (const key of ["terms", "privacy"]) {
    const doc = await call(anon, `select legal_doc_current('${key}', 'en', '') as r`);
    assert.equal(doc.match, "exact");
    assert.ok(doc.body.includes("## "), `${key} has sections`);
    assert.ok(doc.key_points.length >= 1);
    const [row] = await sql(c, `select version, title from legal_docs where key = '${key}'`);
    assert.equal(row.version, doc.version, "legal_docs is on the newest default-locale version");
  }
  const faqs = await call(anon, `select site_faqs_current('en', '') as r`);
  assert.deepEqual(faqs.groups.map((g) => g.id), ["shoppers", "businesses", "pricing", "safety"]);
  assert.equal(faqs.groups.flatMap((g) => g.items).length, 21);
  assert.deepEqual(faqs.groups[3].items[0].link, { to: "/report-a-problem", label: "More about reporting" });
});

test("a published version can never be changed or deleted, by anyone", async () => {
  await rejects(c, null, `update legal_doc_versions set body = 'changed body text that is long enough'`, [], /version_immutable/);
  await rejects(c, null, `delete from legal_doc_versions`, [], /version_immutable/);
  await rejects(c, asAdmin, `update legal_doc_versions set title = 'x'`, [], /permission denied|version_immutable/);
});

test("only the owner reads or writes content, and every change needs a reason", async () => {
  for (const who of [asSupport, asA, anon]) {
    await rejects(c, who, `select admin_legal_save('terms', 'en', '', 'Terms', $1, '[]', $2)`, [BODY, REASON], /forbidden|permission denied/);
    await rejects(c, who, `select admin_faqs_list()`, [], /forbidden|permission denied/);
    await rejects(c, who, `select admin_support_get()`, [], /forbidden|permission denied/);
  }
  await rejects(c, asAdmin, `select admin_legal_save('terms', 'en', '', 'Terms', $1, '[]', 'no')`, [BODY], /reason_required/);
});

test("saving inserts a new version; the old one stays; only the default locale for everywhere moves legal_docs", async () => {
  const before = (await call(asAdmin, `select admin_legal_list('terms') as r`)).length;
  const saved = await call(asAdmin, `select admin_legal_save('terms', 'en', '', 'Terms of Service', $1, '["Short point"]', $2) as r`, [BODY, REASON]);
  assert.match(saved.version, /^\d{4}-\d{2}-\d{2}\.\d+$/);
  const list = await call(asAdmin, `select admin_legal_list('terms') as r`);
  assert.equal(list.length, before + 1);
  assert.equal((await sql(c, `select version from legal_docs where key = 'terms'`))[0].version, saved.version);
  await rejects(c, asAdmin, `select admin_legal_save('terms', 'en', '', 'Terms of Service', $1, '["Short point"]', $2)`, [BODY, REASON], /no_change/);
  const second = await call(asAdmin, `select admin_legal_save('terms', 'en', '', 'Terms of Service', $1, '["Short point"]', $2) as r`, [BODY + "\n\nOne more paragraph of text.", REASON]);
  assert.notEqual(second.version, saved.version);
  // the first save is still there, in full
  const old = await call(asAdmin, `select admin_legal_get('${saved.id}') as r`);
  assert.equal(old.body, BODY);
  // a Swahili version does not touch legal_docs
  await call(asAdmin, `select admin_legal_save('terms', 'sw', '', 'Masharti ya Huduma', $1, '[]', $2) as r`, [BODY, REASON]);
  assert.equal((await sql(c, `select version from legal_docs where key = 'terms'`))[0].version, second.version);
  const [a] = await sql(c, `select action, actor_role from audit_log where action = 'legal.save' order by id desc limit 1`);
  assert.deepEqual([a.action, a.actor_role], ["legal.save", "admin"]);
  await rejects(c, asAdmin, `select admin_legal_save('terms', 'fr', '', 'Conditions', $1, '[]', $2)`, [BODY, REASON], /unknown_locale/);
  await rejects(c, asAdmin, `select admin_legal_save('terms', 'en', 'kenya', 'Terms', $1, '[]', $2)`, [BODY, REASON], /bad_region/);
  await rejects(c, asAdmin, `select admin_legal_save('cookies', 'en', '', 'Terms', $1, '[]', $2)`, [BODY, REASON], /bad_key/);
});

test("documents fall back: region, then language, then the default language", async () => {
  const get = (loc, reg) => call(anon, `select legal_doc_current('privacy', $1, $2) as r`, [loc, reg]);
  assert.deepEqual([(await get("sw", "KE")).locale, (await get("sw", "KE")).match], ["en", "default"], "no Swahili privacy text yet: the default language");
  await call(asAdmin, `select admin_legal_save('privacy', 'sw', '', 'Sera ya Faragha', $1, '[]', $2) as r`, [BODY, REASON]);
  assert.deepEqual([(await get("sw", "KE")).locale, (await get("sw", "KE")).match], ["sw", "locale"]);
  await call(asAdmin, `select admin_legal_save('privacy', 'sw', 'KE', 'Sera ya Faragha (Kenya)', $1, '[]', $2) as r`, [BODY, REASON]);
  const ke = await get("sw", "KE");
  assert.deepEqual([ke.region, ke.match, ke.title], ["KE", "exact", "Sera ya Faragha (Kenya)"]);
  assert.equal((await get("sw", "TZ")).region, "", "another country gets the text for everywhere");
  assert.equal((await get("de", "DE")).locale, "en", "a language with no text gets the default");
  assert.equal(await call(anon, `select legal_doc_current('terms', null, null) as r`).then((d) => d.locale), "en");
});

test("FAQs: create, edit, reorder, hide and delete; the page falls back to the default language as a whole", async () => {
  const id1 = await call(asAdmin, `select admin_faq_save(null, 'sw', '', 'wateja', 'Kwa wateja', 'Ninanunuaje?', 'Wasiliana na biashara moja kwa moja.', null, null, true, $1) as r`, [REASON]);
  const id2 = await call(asAdmin, `select admin_faq_save(null, 'sw', '', 'wateja', 'Kwa wateja', 'Ni bure?', 'Ndiyo.', '/contact', 'Wasiliana nasi', true, $1) as r`, [REASON]);
  const sw = await call(anon, `select site_faqs_current('sw', '') as r`);
  assert.deepEqual([sw.locale, sw.match, sw.groups.length], ["sw", "exact", 1], "a whole set in one language, never a mix");
  assert.deepEqual(sw.groups[0].items.map((i) => i.q), ["Ninanunuaje?", "Ni bure?"]);
  await call(asAdmin, `select admin_faq_reorder(array['${id2}', '${id1}']::uuid[], $1) as r`, [REASON]);
  assert.deepEqual((await call(anon, `select site_faqs_current('sw', '') as r`)).groups[0].items.map((i) => i.q), ["Ni bure?", "Ninanunuaje?"]);
  await call(asAdmin, `select admin_faq_save('${id2}', 'sw', '', 'wateja', 'Kwa wateja', 'Ni bure?', 'Ndiyo, ni bure.', null, null, false, $1) as r`, [REASON]);
  assert.deepEqual((await call(anon, `select site_faqs_current('sw', '') as r`)).groups[0].items.map((i) => i.q), ["Ninanunuaje?"], "an unpublished question is not shown");
  assert.equal((await call(asAdmin, `select admin_faqs_list('sw') as r`)).length, 2, "the editor still lists it");
  await rejects(c, asAdmin, `select admin_faq_save(null, 'sw', '', 'wateja', 'Kwa wateja', 'Swali?', 'Jibu', '/contact', null, true, $1)`, [REASON], /link_needs_both|violates check/);
  await call(asAdmin, `select admin_faq_delete('${id1}', $1) as r`, [REASON]);
  await call(asAdmin, `select admin_faq_delete('${id2}', $1) as r`, [REASON]);
  const back = await call(anon, `select site_faqs_current('sw', 'KE') as r`);
  assert.deepEqual([back.locale, back.match, back.groups.flatMap((g) => g.items).length], ["en", "default", 21]);
  await rejects(c, asAdmin, `select admin_faq_delete('${id1}', $1)`, [REASON], /not_found/);
  const acts = (await sql(c, `select distinct action from audit_log where action like 'faq.%' order by 1`)).map((r) => r.action);
  assert.deepEqual(acts, ["faq.create", "faq.delete", "faq.reorder", "faq.update"]);
});

test("support contacts: international phones, several channels, hours with their own time zone", async () => {
  const good = { phone: "+254700000001", whatsapp: "+447911123456", email: "help@example.test", hours: "Mon to Fri, 8am to 6pm",
    channels: [{ kind: "telegram", value: "@epicmkt_help", label: "Telegram" }, { kind: "sms", value: "+14155550123" }],
    openingHours: { timeZone: "America/New_York", days: [{ days: [1, 2, 3, 4, 5], open: "08:00", close: "18:00" }] } };
  const saved = await call(asAdmin, `select admin_support_save($1::jsonb, $2) as r`, [JSON.stringify(good), REASON]);
  assert.equal(saved.openingHours.timeZone, "America/New_York");
  assert.equal((await call(asAdmin, `select admin_support_get() as r`)).whatsapp, "+447911123456");
  assert.equal((await sql(c, `select version from site_config where key = 'support'`))[0].version >= 1, true);
  const bad = async (patch, re) => rejects(c, asAdmin, `select admin_support_save($1::jsonb, $2)`, [JSON.stringify({ ...good, ...patch }), REASON], re);
  await bad({ phone: "0700000001" }, /invalid_support:phone/);
  await bad({ whatsapp: "+0123" }, /invalid_support:whatsapp/);
  await bad({ email: "not an email" }, /invalid_support:email/);
  await bad({ channels: [{ kind: "fax", value: "1" }] }, /invalid_support:channel_kind/);
  await bad({ channels: [{ kind: "link", value: "http://insecure.test" }] }, /invalid_support:channel_value/);
  await bad({ openingHours: { timeZone: "Mars/Olympus", days: [] } }, /invalid_support:time_zone/);
  await bad({ openingHours: { timeZone: "Europe/Paris", days: [{ days: [1], open: "18:00", close: "08:00" }] } }, /invalid_support:hours_days/);
  const [a] = await sql(c, `select action from audit_log where action = 'support.save' order by id desc limit 1`);
  assert.equal(a.action, "support.save");
});
