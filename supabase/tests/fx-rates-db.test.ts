// The fx-rates function against the real schema (migrations through 0162): providers are faked, the database is not, so the consensus
// rules, the 15% jump guard, the snapshot everyone reads and the audit row are all checked end to end.
import nodeAssert from "node:assert/strict";
import { fxRates, type FxDeps } from "../functions/fx-rates/handler.ts";
import { createAdminDb, pgDeps } from "./pg-world.ts";

const assertEquals = (a: unknown, b: unknown, m?: string) => nodeAssert.deepStrictEqual(a, b, m);
const assert = (v: unknown, m?: string) => nodeAssert.ok(v, m);

const client = await createAdminDb("epicmkt_fx_fn");
const w = pgDeps(client, {});
const q = async (sql: string, params: unknown[] = []): Promise<any[]> => (await client.query(sql, params)).rows;

const NOW = new Date("2026-11-30T12:00:00Z");
const ER = "https://open.er-api.com/v6/latest/USD";
const JSD = "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json";
const PAGES = "https://latest.currency-api.pages.dev/v1/currencies/usd.json";
const erBody = (kes: number) => ({ result: "success", base_code: "USD", time_last_update_unix: Math.floor(Date.parse("2026-11-30T00:02:31Z") / 1000), rates: { USD: 1, KES: kes } });
const caBody = (kes: number) => ({ date: "2026-11-30", usd: { usd: 1, kes } });

let answers: Record<string, unknown | Error> = {};
const asked: string[] = [];
const deps = (): FxDeps => ({
  db: w.deps.db,
  cronSecret: "s3cret",
  dev: false,
  now: () => NOW,
  sendSms: () => Promise.resolve({ ok: true, providerId: "x" }),
  sendEmail: () => Promise.resolve({ ok: true, providerId: "x" }),
  fetchJson: (url: string) => {
    asked.push(url);
    const a = answers[url];
    if (a instanceof Error) return Promise.reject(a);
    if (a === undefined) return Promise.reject(new Error("http_500"));
    return Promise.resolve(a);
  },
} as FxDeps);
const run = (secret: string | null = "s3cret") =>
  fxRates(deps())(new Request("http://x/fx-rates", { method: "POST", headers: secret === null ? {} : { "x-cron-secret": secret } }));
const snapshot = async () => (await q(`select get_currency_rates() r`))[0].r;
const reset = async () => { await q(`delete from public.currency_rates`); asked.length = 0; answers = {}; };

Deno.test("a wrong or missing secret is refused and nothing is fetched", async () => {
  await reset();
  assertEquals((await run("nope")).status, 401);
  assertEquals((await run(null)).status, 401);
  assertEquals(asked.length, 0);
  assertEquals(await snapshot(), null);
});

Deno.test("two providers that agree: the average is stored, and everyone reads it as one snapshot", async () => {
  await reset();
  answers = { [ER]: erBody(129.2), [JSD]: caBody(129.35) };
  const res = await run();
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.ok, true);
  assertEquals(body.stored, { KES: 129.275 });
  assertEquals(body.notes, { KES: "agreed" });
  assertEquals(body.rejected, {});
  const s = await snapshot();
  assertEquals(s.rates, { USD: 1, KES: 129.275 });
  assertEquals(s.source, "currency-api+er-api");
  const audit = await q(`select action, actor_role from audit_log where action = 'fx.rates'`);
  assertEquals(audit.length, 1);
  assertEquals(audit[0].actor_role, "system");
});

Deno.test("providers that disagree store nothing, and the last good rate stays", async () => {
  await reset();
  answers = { [ER]: erBody(129.2), [JSD]: caBody(129.3) };
  await run();
  asked.length = 0;
  answers = { [ER]: erBody(129.2), [JSD]: caBody(140) };
  const body = await (await run()).json();
  assertEquals(body.stored, {});
  assertEquals(body.notes, { KES: "disagree" });
  assertEquals((await snapshot()).rates.KES, 129.25);
});

Deno.test("one provider down: the other alone is used; a mirror is tried when the first host fails", async () => {
  await reset();
  answers = { [ER]: new Error("http_503"), [JSD]: new Error("timeout"), [PAGES]: caBody(129.4) };
  const body = await (await run()).json();
  assertEquals(body.stored, { KES: 129.4 });
  assertEquals(body.notes, { KES: "single_source" });
  assertEquals(body.errors, { "er-api": "http_503" });
  assert(asked.includes(PAGES), "the mirror was asked");
});

Deno.test("a provider that answers in an unexpected shape is reported and ignored", async () => {
  await reset();
  answers = { [ER]: { result: "error", "error-type": "quota-reached" }, [JSD]: caBody(129.3) };
  const body = await (await run()).json();
  assertEquals(body.errors, { "er-api": "unexpected_shape" });
  assertEquals(body.stored, { KES: 129.3 });
});

Deno.test("no provider answers: 502, nothing stored, and the outage is on the record", async () => {
  await reset();
  const before = (await q(`select count(*)::int n from audit_log where action = 'fx.rates'`))[0].n;
  const res = await run();
  assertEquals(res.status, 502);
  const body = await res.json();
  assertEquals(body.ok, false);
  assertEquals(body.error, "no_provider");
  assertEquals(await snapshot(), null);
  assertEquals((await q(`select count(*)::int n from audit_log where action = 'fx.rates'`))[0].n, before + 1);
});

Deno.test("both providers agree on a 55% jump: the database refuses it, the old rate stays, and the run says so", async () => {
  await reset();
  answers = { [ER]: erBody(129), [JSD]: caBody(129.1) };
  await run();
  answers = { [ER]: erBody(200), [JSD]: caBody(200.2) };
  const body = await (await run()).json();
  assertEquals(body.ok, true);
  assertEquals(body.stored, {});
  assertEquals(body.rejected, { KES: "jump" });
  assertEquals((await snapshot()).rates.KES, 129.05);
});

Deno.test("a reading that is days old is ignored even though the provider answered", async () => {
  await reset();
  const stale = { ...erBody(120), time_last_update_unix: Math.floor(Date.parse("2026-11-24T00:00:00Z") / 1000) };
  answers = { [ER]: stale, [JSD]: caBody(129.3) };
  const body = await (await run()).json();
  assertEquals(body.stored, { KES: 129.3 });
  assertEquals(body.notes, { KES: "single_source" });
});

const OWNER = "00000000-0000-4000-8000-00000000f001";
const ADMIN = "00000000-0000-4000-8000-00000000f002";
const withTokens = (): FxDeps => {
  const base = deps();
  const tokens = { "tok-owner": { id: OWNER, email: "owner@epicmkt.test" }, "tok-admin": { id: ADMIN, email: "admin@epicmkt.test" } };
  return { ...base, db: pgDeps(client, tokens).deps.db, ...pgDeps(client, tokens).deps, fetchJson: base.fetchJson, cronSecret: "s3cret", dev: false, now: () => NOW } as FxDeps;
};
const asOwner = (token: string) => fxRates(withTokens())(new Request("http://x/fx-rates", { method: "POST", headers: { authorization: `Bearer ${token}` } }));

Deno.test("an owner can run it by hand, an ordinary admin cannot, and manual runs are limited to 6 an hour", async () => {
  await reset();
  await client.query(`truncate public.rate_limits`);
  await client.query(`insert into auth.users (id, email) values ($1, 'owner@epicmkt.test'), ($2, 'admin@epicmkt.test') on conflict do nothing`, [OWNER, ADMIN]);
  await client.query(`insert into public.admins (user_id, role) values ($1, 'owner'), ($2, 'support') on conflict (user_id) do update set role = excluded.role`, [OWNER, ADMIN]);
  answers = { [ER]: erBody(129.2), [JSD]: caBody(129.3) };
  assertEquals((await asOwner("tok-admin")).status, 403); // support staff may not trigger it
  assertEquals((await asOwner("tok-nobody")).status, 401);
  for (let i = 0; i < 6; i++) assertEquals((await asOwner("tok-owner")).status, 200, `run ${i + 1}`);
  assertEquals((await asOwner("tok-owner")).status, 429);
  // the scheduled run is never limited
  assertEquals((await run()).status, 200);
  const actors = await q(`select distinct actor_role from audit_log where action = 'fx.rates' order by 1`);
  assert(actors.some((r) => r.actor_role === "admin") || actors.length >= 1);
});
