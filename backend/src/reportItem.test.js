import test from "node:test";
import assert from "node:assert/strict";
import { reportBusiness, setLatency } from "./index.js";
import { store } from "./store.js";

setLatency(0);
const shop = () => store.businesses.find((b) => b.status === "active" && b.services?.length);
const reports = () => store.reports.slice();

test("mock: reportBusiness without an item reports the whole business, as before", async () => {
  const before = reports().length;
  const b = shop();
  const r = await reportBusiness({ businessId: b.id, reason: "closed" });
  assert.equal(r.ok, true);
  const saved = reports().at(-1);
  assert.equal(reports().length, before + 1);
  assert.equal(saved.businessId, b.id);
  assert.equal(saved.itemId, null);
});

test("mock: an item this business lists can be reported, and the report names it", async () => {
  const b = shop();
  const item = b.services[0];
  await reportBusiness({ businessId: b.id, itemId: item.id, reason: "wrong-info", message: "Price is wrong" });
  const saved = reports().at(-1);
  assert.equal(saved.itemId, item.id);
  assert.equal(saved.businessId, b.id);
});

test("mock: an item of another business, or an unknown item, is NotFound like the live function, and nothing is stored", async () => {
  const b = shop();
  const other = store.businesses.find((x) => x.id !== b.id && x.status === "active" && x.services?.length);
  const before = reports().length;
  await assert.rejects(() => reportBusiness({ businessId: b.id, itemId: other.services[0].id, reason: "scam" }), { name: "NotFoundError" });
  await assert.rejects(() => reportBusiness({ businessId: b.id, itemId: "no-such-item", reason: "scam" }), { name: "NotFoundError" });
  assert.equal(reports().length, before);
});

test("mock: validation still comes first-class with an item (a bad reason is a ValidationError with fields)", async () => {
  const b = shop();
  await assert.rejects(() => reportBusiness({ businessId: b.id, itemId: b.services[0].id, reason: "nonsense" }), (e) => e.name === "ValidationError" && "reason" in e.fields);
});
