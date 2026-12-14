// Writes supabase/live-contract.json: every column of every public_* view, as a fresh database built from all migrations has them.
// The browser app reads these views; check-live-contract.mjs asks the LIVE project for the same columns, so a code release that is ahead
// of its migrations is caught by a check, not by a shopper. Run: node scripts/gen-live-contract.mjs   (the test in
// supabase/tests/live-contract.test.mjs fails when this file is out of date).
import { writeFileSync } from "node:fs";
import { createDatabase, connect, sql } from "../supabase/tests/db.mjs";

export async function currentContract() {
  const c = await connect(await createDatabase({ database: "contract_db" }));
  try {
    const rows = await sql(c, `select c.relname as view, a.attname as col
      from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
      where n.nspname = 'public' and c.relkind = 'v' and c.relname like 'public\\_%' order by c.relname, a.attnum`);
    const views = {};
    for (const r of rows) (views[r.view] ??= []).push(r.col);
    return { views };
  } finally {
    await c.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const contract = await currentContract();
  writeFileSync("supabase/live-contract.json", JSON.stringify(contract, null, 2) + "\n");
  console.log(`${Object.keys(contract.views).length} views -> supabase/live-contract.json`);
}
