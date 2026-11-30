import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createDatabase, connect } from "./db.mjs";

const ledger = readFileSync(new URL("../ledger-0165-0171.sql", import.meta.url), "utf8");
const measured = [
  "hotel-room", "hostel-bed", "property-rental", "commercial-space-rental", "towing-recovery", "passenger-ride", "freight-haulage",
  "tuition-lessons", "computer-music-classes", "sauna-steam", "meat-by-weight", "produce", "rope-wire-by-metre", "laundry-by-weight",
  "fabric-by-metre", "processed-meat", "offal-bones", "fish", "mama-mboga-produce", "milling-service",
];

let c;

before(async () => {
  c = await connect(await createDatabase({ database: "epicmkt_ledger" }));
  await c.query(
    `insert into public.product_types (id, slug, name, kind, department_id, category_ids, restricted_to, quantity_mode, axes, spec_rows, extras)
     select id, id, id, 'good', 'food-drink', '{}'::text[], '{}'::text[], 'measure', '[]'::jsonb, '[]'::jsonb, '{"measureUnit":"kg"}'::jsonb
       from unnest($1::text[]) as id on conflict (id) do update set extras = public.product_types.extras || '{"measureUnit":"kg"}'::jsonb`,
    [measured],
  );
});
after(async () => { await c.end(); });

async function run(mutate) {
  await c.query("begin");
  try {
    if (mutate) await c.query(mutate);
    await c.query("set transaction read only");
    return (await c.query(ledger)).rows;
  } finally {
    await c.query("rollback");
  }
}

const row = (rows, mig) => rows.find((r) => r.migration === mig);

test("a database with every migration applied reads applied for all seven", async () => {
  const rows = await run();
  assert.deepEqual(rows.map((r) => r.migration), ["0165", "0166", "0167", "0168", "0169", "0170", "0171"]);
  for (const r of rows) {
    assert.equal(r.status, "applied", `${r.migration}: ${r.missing}`);
    assert.equal(r.missing, "nothing missing");
    assert.equal(r.run_this_file, "");
  }
});

test("the query changes nothing: it runs in a read-only transaction", async () => {
  await c.query("begin read only");
  try {
    const { rows } = await c.query(ledger);
    assert.equal(rows.length, 7);
  } finally {
    await c.query("rollback");
  }
});

test("an old log_search reads as not applied and names the file to run", async () => {
  const rows = await run(`create or replace function public.log_search(p_term text, p_county text default null) returns void language sql as $$ select $$`);
  assert.equal(row(rows, "0165").status, "NOT applied");
  assert.equal(row(rows, "0165").run_this_file, "0165_log_search_always_records.sql");
  assert.equal(row(rows, "0166").status, "applied");
});

test("a half-applied deletion migration reads as partly applied and says what is missing", async () => {
  const rows = await run(`drop function public.deletion_requests_expire(integer)`);
  const r = row(rows, "0169");
  assert.equal(r.status, "PARTLY applied");
  assert.match(r.missing, /deletion function is missing/);
  assert.equal(r.run_this_file, "0169_seller_deletion_request.sql");
});

test("a missing column is reported", async () => {
  const rows = await run(`alter table public.businesses drop column deletion_prev_status`);
  assert.match(row(rows, "0169").missing, /deletion_prev_status is missing/);
});

test("types without a measure unit are listed by name", async () => {
  const rows = await run(`update public.product_types set extras = extras - 'measureUnit' where id in ('hotel-room', 'fish')`);
  const r = row(rows, "0170");
  assert.equal(r.status, "PARTLY applied");
  assert.match(r.missing, /fish has no measure unit; hotel-room has no measure unit/);
});

test("missing catalogue rows are reported for 0167", async () => {
  const rows = await run(`delete from public.product_types where id = 'water-by-litre'`);
  assert.match(row(rows, "0167").missing, /loose-cereals-pulses and water-by-litre are missing/);
});

test("old measure settings code reads as not applied for 0171", async () => {
  const rows = await run(
    `create or replace function public.product_type_body(t public.product_types) returns jsonb language sql stable as $$ select '{}'::jsonb $$;
     create or replace function public.admin_check_product_type(p_id text, p_type jsonb) returns jsonb language sql stable as $$ select '{}'::jsonb $$`,
  );
  assert.equal(row(rows, "0171").status, "NOT applied");
});
