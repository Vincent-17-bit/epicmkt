import { test } from "node:test";
import assert from "node:assert/strict";
import { missingCurrencySchema, schemaTolerantFetch, withoutCurrencyColumns, withoutCurrencyParams } from "./schema.js";

const OLD_DB = JSON.stringify({ code: "42703", message: "column public_items.currency does not exist" });

test("currency and country leave a select list; nothing else does", () => {
  assert.equal(withoutCurrencyColumns("https://x/rest/v1/public_items?select=id,price,currency,unit&limit=5"), "https://x/rest/v1/public_items?select=id,price,unit&limit=5");
  assert.equal(withoutCurrencyColumns("v?select=id%2Ccountry%2Cname"), "v?select=id%2Cname");
  assert.equal(withoutCurrencyColumns("v?select=id,b:businesses(id,currency),currency"), "v?select=id,b:businesses(id,currency)");
  assert.equal(withoutCurrencyColumns("v?select=id,name"), "v?select=id,name");
  assert.equal(withoutCurrencyColumns("v?select=currency"), "v?select=currency");
});

test("the price-currency argument leaves a function call body", () => {
  assert.equal(withoutCurrencyParams('{"p_query":"a","p_price_currency":"USD"}'), '{"p_query":"a"}');
  assert.equal(withoutCurrencyParams('{"p_query":"a"}'), '{"p_query":"a"}');
  assert.equal(withoutCurrencyParams("nope"), "nope");
});

test("only a missing column or argument counts", () => {
  assert.ok(missingCurrencySchema(400, OLD_DB));
  assert.ok(missingCurrencySchema(404, '{"code":"PGRST202","message":"Could not find the function public.search_facets(p_category, p_price_currency, p_query) in the schema cache"}'));
  assert.ok(!missingCurrencySchema(400, '{"code":"22P02","message":"invalid input syntax"}'));
  assert.ok(!missingCurrencySchema(500, OLD_DB));
  assert.ok(!missingCurrencySchema(400, '{"message":"column public_items.price does not exist"}'));
});

test("a refused request is repeated once without the currency, then every later one goes straight without it", async () => {
  const seen = [];
  const base = async (url) => {
    seen.push(url);
    return url.includes("currency") ? new Response(OLD_DB, { status: 400 }) : new Response("[]", { status: 200 });
  };
  const state = { legacy: false };
  let told = 0;
  const f = schemaTolerantFetch(base, state, () => (told += 1));
  const a = await f("https://x/rest/v1/public_items?select=id,currency");
  assert.equal(a.status, 200);
  assert.deepEqual(seen, ["https://x/rest/v1/public_items?select=id,currency", "https://x/rest/v1/public_items?select=id"]);
  assert.equal(state.legacy, true);
  assert.equal(told, 1);
  seen.length = 0;
  await f("https://x/rest/v1/public_items?select=id,currency,name");
  assert.deepEqual(seen, ["https://x/rest/v1/public_items?select=id,name"]);
  assert.equal(told, 1);
});

test("a healthy database, other errors and other hosts pass straight through", async () => {
  const state = { legacy: false };
  const ok = schemaTolerantFetch(async () => new Response("[]", { status: 200 }), state);
  assert.equal((await ok("https://x/rest/v1/public_items?select=id,currency")).status, 200);
  const bad = schemaTolerantFetch(async () => new Response('{"message":"boom"}', { status: 400 }), state);
  assert.equal((await bad("https://x/rest/v1/public_items?select=id,currency")).status, 400);
  assert.equal(state.legacy, false);
  const other = schemaTolerantFetch(async () => new Response(OLD_DB, { status: 400 }), state);
  assert.equal((await other("https://cdn.example/thing?select=currency")).status, 400);
  assert.equal(state.legacy, false);
});

test("a function call loses its price-currency argument", async () => {
  const bodies = [];
  const base = async (_u, init) => {
    bodies.push(init.body);
    return init.body.includes("p_price_currency") ? new Response('{"code":"PGRST202","message":"Could not find the function public.search_facets(p_price_currency) in the schema cache"}', { status: 404 }) : new Response("{}", { status: 200 });
  };
  const f = schemaTolerantFetch(base, { legacy: false });
  const r = await f("https://x/rest/v1/rpc/search_facets", { method: "POST", body: '{"p_query":"a","p_price_currency":"USD"}' });
  assert.equal(r.status, 200);
  assert.deepEqual(bodies, ['{"p_query":"a","p_price_currency":"USD"}', '{"p_query":"a"}']);
});

test("a missing rates function switches to single currency even though nothing can be left out of that call", async () => {
  const state = { legacy: false };
  let told = 0;
  const f = schemaTolerantFetch(async () => new Response('{"code":"PGRST202","message":"Could not find the function public.get_currency_rates without parameters in the schema cache"}', { status: 404 }), state, () => (told += 1));
  const r = await f("https://x/rest/v1/rpc/get_currency_rates", { method: "POST", body: "{}" });
  assert.equal(r.status, 404);
  assert.equal(state.legacy, true);
  assert.equal(told, 1);
});
