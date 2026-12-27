import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, connect, sql, asA, asAdmin, tx } from "./db.mjs";

// 0224: the M-Pesa helpers run with full rights, so nobody may call them from a browser.
let c;
before(async () => { c = await connect(await createDatabase({ database: "epicmkt_helpers" })); });
after(async () => { await c.end(); });

const calls = [
  "select public.mpesa_queue_sms(null, null, '+254700000000', 'x', 'probe')",
  "select public.mpesa_resolve('x', null)",
  "select public.mpesa_suggest('x', null)",
  "select public.mpesa_candidate('business', null, 'x')",
  "select public.entity_has_phone('business', null, 'x')",
];

test("visitors, sellers and admins cannot call the payment helpers from a browser", async () => {
  for (const who of [{ role: "anon" }, asA, asAdmin]) {
    for (const call of calls) await assert.rejects(tx(c, who, (k) => sql(k, call)), /permission denied/, call);
  }
});
