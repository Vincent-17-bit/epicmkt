// Migration 0187: a shop prices in one currency; rates are stored and read safely; SQL and the browser agree on every estimate.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import { asA, asAdmin, asB, asService, connect, createDatabase, ids, rejects, seedFixtures, sql, tx } from "./db.mjs";
import { estimate, readRates } from "../../shared/src/money/index.js";

const here = dirname(fileURLToPath(import.meta.url));
let c;
before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_currency" }));
  await seedFixtures(c);
  await sql(c, `update public.businesses set paid_until = now() + interval '30 days'`);
});
after(async () => c?.end());

const as = (who, text, params) => tx(c, who, (k) => sql(k, text, params), { commit: true });
const item = async (biz, name, price, extra = {}) => {
  const cols = { business_id: biz, name, price, visible: true, draft: false, ...extra };
  const keys = Object.keys(cols);
  return (await sql(c, `insert into items (${keys.join(",")}) values (${keys.map((_, i) => `$${i + 1}`).join(",")}) returning id`, Object.values(cols)))[0].id;
};
const store = (rates, source = "test", force = false) => as(asService, `select store_currency_rates($1::jsonb, $2, $3) r`, [JSON.stringify(rates), source, force]).then((r) => r[0].r);
const snapshot = () => as(null, `select get_currency_rates() r`).then((r) => r[0].r);
const clearRates = () => sql(c, `delete from public.currency_rates`);

test("every existing shop is KES in Kenya, and the public views say so", async () => {
  const [b] = await sql(c, `select currency, country from public.businesses where id = $1`, [ids.bizA]);
  assert.deepEqual(b, { currency: "KES", country: "KE" });
  await item(ids.bizA, "Loaf", 100);
  assert.deepEqual((await sql(c, `select currency, country from public.public_businesses where id = $1`, [ids.bizA]))[0], { currency: "KES", country: "KE" });
  assert.equal((await sql(c, `select currency from public.public_items where business_id = $1`, [ids.bizA]))[0].currency, "KES");
  for (const v of ["public_flash_sales", "public_offers"]) {
    const cols = (await sql(c, `select column_name from information_schema.columns where table_schema = 'public' and table_name = $1`, [v])).map((r) => r.column_name);
    assert.ok(cols.includes("currency") && cols.includes("country"), v);
  }
});

test("the currency list is a table: only enabled currencies can be chosen", async () => {
  assert.deepEqual((await sql(c, `select code, scale from public.currencies order by code`)), [{ code: "KES", scale: 1 }, { code: "USD", scale: 100 }]);
  await rejects(c, null, `update public.businesses set currency = 'EUR' where id = $1`, [ids.bizB], /violates foreign key/);
  await rejects(c, asB, `select seller_set_currency('EUR')`, [], /invalid_currency/);
  await rejects(c, asB, `select seller_set_currency('USD', 'USA')`, [], /invalid_country/);
});

test("a seller picks USD before listing anything, and not after", async () => {
  // bizB has nothing priced: free to choose.
  const r = await as(asB, `select seller_set_currency('usd', 'us') r`);
  assert.deepEqual(r[0].r, { currency: "USD", country: "US" });
  assert.deepEqual((await sql(c, `select currency, country from public.public_businesses where id = $1`, [ids.bizB]))[0], { currency: "USD", country: "US" });
  assert.equal((await sql(c, `select count(*)::int n from audit_log where action = 'currency_changed'`))[0].n, 1);
  // bizA already has an item: locked.
  await rejects(c, asA, `select seller_set_currency('USD')`, [], /currency_locked/);
  await rejects(c, null, `update public.businesses set currency = 'USD' where id = $1`, [ids.bizA], /currency_locked/);
  // same value is not a change
  await sql(c, `update public.businesses set currency = 'KES' where id = $1`, [ids.bizA]);
  await sql(c, `update public.businesses set currency = 'USD' where id = $1`, [ids.bizB]);
});

test("a visitor cannot choose a currency for someone else's shop", async () => {
  await rejects(c, { sub: "00000000-0000-0000-0000-0000000000ff" }, `select seller_set_currency('USD')`, [], /not_a_seller/);
});

test("USD prices are stored as whole cents", async () => {
  await sql(c, `update public.businesses set currency = 'USD' where id = $1`, [ids.bizB]);
  const id = await item(ids.bizB, "Headphones", 12900);
  assert.equal((await sql(c, `select price::int p from items where id = $1`, [id]))[0].p, 12900);
});

test("rates: stored once, read as one snapshot whose age is the oldest rate", async () => {
  await clearRates();
  assert.equal(await snapshot(), null);
  const r = await store({ KES: 129.2 }, "provider-a");
  assert.deepEqual(r, { stored: { KES: 129.2 }, rejected: {} });
  const s = await snapshot();
  assert.equal(s.base, "USD");
  assert.deepEqual(s.rates, { USD: 1, KES: 129.2 });
  assert.equal(s.source, "provider-a");
  // the browser reads it with the same reader the app uses
  const read = readRates(s);
  assert.equal(read.rates.KES, 129.2);
  assert.ok(Date.now() - Date.parse(read.fetchedAt) < 60_000);
});

test("rates: bad input is refused and reported, never stored", async () => {
  await clearRates();
  await store({ KES: 129.2 });
  const r = await store({ KES: -1, EUR: 0.9, USD: 5, XXX: "abc" });
  assert.deepEqual(r.stored, {});
  assert.equal(r.rejected.KES, "invalid");
  assert.equal(r.rejected.EUR, "unsupported");
  assert.equal(r.rejected.XXX, "unsupported");
  assert.equal((await snapshot()).rates.KES, 129.2);
  const j = await store({ KES: 300 });          // +132%: a glitch, not a market
  assert.deepEqual(j.rejected, { KES: "jump" });
  assert.equal((await snapshot()).rates.KES, 129.2);
  assert.deepEqual((await store({ KES: 140 })).stored, { KES: 140 }); // +8%: fine
  assert.deepEqual((await store({ KES: 300 }, "operator", true)).stored, { KES: 300 }); // forced after checking
  await rejects(c, asService, `select store_currency_rates('[]'::jsonb, 'x')`, [], /invalid_rates/);
  await rejects(c, asService, `select store_currency_rates('{"KES":1}'::jsonb, '')`, [], /invalid_source/);
  assert.equal((await sql(c, `select count(*)::int n from public.currency_rates`))[0].n >= 3, true); // history is kept
});

test("rates: nobody but the service role can write them, and the table cannot be read directly", async () => {
  await rejects(c, asA, `select store_currency_rates('{"KES":129}'::jsonb, 'x')`, [], /permission denied/);
  await rejects(c, { role: "anon" }, `select store_currency_rates('{"KES":129}'::jsonb, 'x')`, [], /permission denied/);
  await rejects(c, asA, `select * from public.currency_rates`, [], /permission denied/);
  await rejects(c, { role: "anon" }, `select public.fx_estimate_major(100, 'KES', 'USD')`, [], /permission denied/);
  assert.equal((await as({ role: "anon" }, `select get_currency_rates() r`))[0].r.rates.USD, 1); // the snapshot itself is public
});

test("rates: a rate older than 72 hours is not used, and the admin page says so", async () => {
  await clearRates();
  await store({ KES: 129.2 });
  assert.equal((await as(asAdmin, `select admin_currency_rates() r`))[0].r.state, "fresh");
  await sql(c, `update public.currency_rates set fetched_at = now() - interval '50 hours'`);
  assert.equal((await as(asAdmin, `select admin_currency_rates() r`))[0].r.state, "stale");
  assert.equal((await sql(c, `select public.fx_rate('KES') r`))[0].r, "129.20000000");
  await sql(c, `update public.currency_rates set fetched_at = now() - interval '80 hours'`);
  assert.equal((await as(asAdmin, `select admin_currency_rates() r`))[0].r.state, "expired");
  assert.equal((await sql(c, `select public.fx_rate('KES') r`))[0].r, null);
  assert.equal((await sql(c, `select public.fx_estimate_major(5000, 'USD', 'KES') r`))[0].r, null);
  assert.equal(Number((await sql(c, `select public.fx_estimate_major(5000, 'USD', 'USD') r`))[0].r), 50); // same currency never needs a rate
  await rejects(c, asA, `select admin_currency_rates()`, [], /not_admin/);
  await clearRates();
  assert.equal((await as(asAdmin, `select admin_currency_rates() r`))[0].r.state, "none");
});

test("history is pruned after 180 days but the latest rate of a currency is never deleted", async () => {
  await clearRates();
  await sql(c, `insert into public.currency_rates (quote, rate, source, fetched_at) values ('KES', 120, 'old', now() - interval '400 days'), ('KES', 125, 'old', now() - interval '200 days'), ('KES', 129, 'new', now() - interval '1 day')`);
  await store({ KES: 130 });
  assert.deepEqual((await sql(c, `select rate::float r from public.currency_rates order by fetched_at`)).map((r) => r.r), [129, 130]);
  await sql(c, `delete from public.currency_rates where fetched_at > now() - interval '1 hour'`);
  await sql(c, `update public.currency_rates set fetched_at = now() - interval '300 days'`);
  await store({ KES: 129.5 }); // the 300-day-old rate has a newer one now, so it goes
  assert.equal((await sql(c, `select count(*)::int n from public.currency_rates`))[0].n, 1);
});

test("SQL and the browser compute the SAME estimate for hundreds of prices, both ways", async () => {
  for (const rate of [129.2, 128.7345, 131.05, 99.99]) {
    await clearRates();
    await store({ KES: rate });
    const snap = readRates(await snapshot());
    let n = 0;
    const cases = [];
    for (let m = 0; m <= 8; m += 1) for (const f of [1, 1.7, 2.5, 3.3, 4.9, 6.1, 7.7, 9.3]) cases.push(Math.max(1, Math.round(f * 10 ** m)));
    cases.push(1, 2, 3, 99, 100, 101, 129, 130, 1292, 12920, 5000, 4999, 4900, 12900, 34900);
    for (const [from, to] of [["USD", "KES"], ["KES", "USD"]]) {
      for (const stored of cases) {
        const js = estimate(stored, from, to, snap);
        const [row] = await sql(c, `select public.fx_estimate_major($1::numeric, $2, $3) r`, [stored, from, to]);
        // the JS estimate is in the target's stored units, SQL's is in major units: put them on one scale
        const scale = to === "USD" ? 100 : 1;
        assert.equal(Number(row.r), js.stored / scale, `${stored} ${from}->${to} @${rate}: sql ${row.r} vs js ${js.stored / scale}`);
        n += 1;
      }
    }
    assert.ok(n > 120);
  }
});

test("price filters and sorts compare in the visitor's currency, for the shop's own currency or another", async () => {
  await clearRates();
  await store({ KES: 129.2 });
  await sql(c, `update public.businesses set currency = 'KES' where id = $1`, [ids.bizA]);
  await sql(c, `update public.items set price = 1500 where business_id = $1`, [ids.bizA]);   // KES 1,500
  await sql(c, `delete from items where business_id = $1`, [ids.bizB]);
  await item(ids.bizB, "Studio headphones", 5000);                                          // USD 50.00, bizB prices in USD
  const find = (args) => as(null, `select search_businesses(${args}) r`).then((r) => r[0].r.items.map((b) => b.slug));
  // In KES: USD 50 is about KES 6,600 (6,460 + 1%, rounded up), so it is between 6,000 and 7,000 and the KES shop is not.
  assert.deepEqual(await find(`p_min_price => 6000, p_max_price => 7000`), ["shop-b"]);
  assert.deepEqual(await find(`p_min_price => 1000, p_max_price => 2000`), ["shop-a"]);
  // In USD: KES 1,500 is about USD 11.7 (a bit over 11.6), the USD shop is exactly 50.
  assert.deepEqual(await find(`p_min_price => 10, p_max_price => 20, p_price_currency => 'USD'`), ["shop-a"]);
  assert.deepEqual(await find(`p_min_price => 40, p_max_price => 60, p_price_currency => 'USD'`), ["shop-b"]);
  // sorted by price, mixed currencies, in one currency's terms
  assert.deepEqual(await find(`p_sort => 'price_asc'`), ["shop-a", "shop-b"]);
  assert.deepEqual(await find(`p_sort => 'price_desc'`), ["shop-b", "shop-a"]);
  assert.deepEqual(await find(`p_sort => 'price_asc', p_price_currency => 'USD'`), ["shop-a", "shop-b"]);
  // what comes back says which currency each shop is in, and its from_price is still in the shop's own units
  const items = (await as(null, `select search_businesses() r`))[0].r.items;
  assert.deepEqual(items.map((b) => [b.slug, b.currency, Number(b.from_price)]).sort(), [["shop-a", "KES", 1500], ["shop-b", "USD", 5000]]);
  // with no usable rate a price in another currency cannot be compared: left out of a price filter, never mis-compared
  await clearRates();
  assert.deepEqual(await find(`p_min_price => 1, p_max_price => 99999999`), ["shop-a"]);
  assert.deepEqual((await find(``)).sort(), ["shop-a", "shop-b"]); // but still listed with no price filter
});

test("the old call shape still works: no p_price_currency means KES", async () => {
  await store({ KES: 129.2 });
  const r = (await as(null, `select search_businesses('', null, null, null, false, false, false, null, null, null, 6000, 7000) r`))[0].r;
  assert.deepEqual(r.items.map((b) => b.slug), ["shop-b"]);
});

test("search facets give the price range in the visitor's currency", async () => {
  const f = (cur) => as(null, `select search_facets('', null, $1) r`, [cur]).then((r) => r[0].r.price);
  const kes = await f("KES");
  assert.equal(Number(kes.min), 1500);
  assert.equal(Number(kes.max), 6600);
  const usd = await f("USD");
  assert.equal(Number(usd.max), 50);
  assert.ok(Number(usd.min) > 11 && Number(usd.min) < 12, String(usd.min));
});

test("snapshots and browse functions carry the currency", async () => {
  const snap = (await as(null, `select products_snapshot(100) r`))[0].r;
  const head = snap.items.find((i) => i.name === "Studio headphones");
  assert.equal(head.currency, "USD");
  assert.equal(snap.items.find((i) => i.name === "Loaf").currency, "KES");
  assert.deepEqual(snap.businesses.map((b) => [b.slug, b.currency, b.country]).sort(), [["shop-a", "KES", "KE"], ["shop-b", "USD", "US"]]);
  const byIds = (await as(null, `select products_by_ids($1::uuid[]) r`, [[head.id]]))[0].r;
  assert.equal(byIds.items[0].currency, "USD");
  assert.equal(byIds.businesses[0].currency, "USD");
  const browse = (await as(null, `select browse_snapshot() r`))[0].r;
  assert.deepEqual(browse.businesses.map((b) => [b.slug, b.currency]).sort(), [["shop-a", "KES"], ["shop-b", "USD"]]);
  const ex = (await as({ role: "service_role" }, `select * from search_example_item('headphones')`))[0];
  assert.equal(ex.currency, "USD");
  assert.equal((await as(asService, `select * from search_trending_resolve('headphones')`))[0].currency, "USD");
});

test("running 0162 again changes nothing and breaks nothing", async () => {
  const file = readFileSync(join(here, "..", "migrations", "0187_multi_currency.sql"), "utf8");
  await store({ KES: 129.2 });
  await sql(c, file);
  await sql(c, file);
  assert.equal((await sql(c, `select count(*)::int n from public.currencies`))[0].n, 2);
  assert.equal((await snapshot()).rates.KES, 129.2);
  assert.equal((await sql(c, `select currency from public.businesses where id = $1`, [ids.bizB]))[0].currency, "USD");
  assert.deepEqual((await as(null, `select search_businesses('', null, null, null, false, false, false, null, null, null, 6000, 7000) r`))[0].r.items.map((b) => b.slug), ["shop-b"]);
});

test("a shop outside Kenya can place its pin anywhere real; a Kenyan shop still cannot leave Kenya", async () => {
  // bizA is a Kenyan shop: Chicago is refused, Nairobi is fine.
  await rejects(c, asA, `select seller_set_location(41.8781, -87.6298)`, [], /invalid_location/);
  assert.deepEqual((await as(asA, `select seller_set_location(-1.2921, 36.8219, 'CBD') r`))[0].r, { lat: -1.2921, lng: 36.8219, address: "CBD" });
  // bizB prices in USD and is based in the US (earlier tests chose that): Chicago is accepted.
  const r = (await as(asB, `select seller_set_location(41.8781, -87.6298, 'N Clark St') r`))[0].r;
  assert.deepEqual(r, { lat: 41.8781, lng: -87.6298, address: "N Clark St" });
  // but never an unset position or a point that is not on Earth, anywhere
  for (const [lat, lng] of [[0, 0], [91, 10], [10, 181], [-91, 0], [10, -181]]) {
    await rejects(c, asB, `select seller_set_location($1, $2)`, [lat, lng], /invalid_location/);
    await rejects(c, asA, `select seller_set_location($1, $2)`, [lat, lng], /invalid_location/);
  }
  await rejects(c, asB, `select seller_set_location(null, 5)`, [], /invalid_location/);
  await rejects(c, asB, `select seller_set_location('NaN'::float8, 5)`, [], /invalid_location/);
  // the lat/lng the buyers see are the ones saved
  assert.deepEqual((await sql(c, `select lat, lng from public.public_businesses where id = $1`, [ids.bizB]))[0], { lat: 41.8781, lng: -87.6298 });
});
