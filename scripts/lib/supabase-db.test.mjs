import test from "node:test";
import assert from "node:assert/strict";
import { retryingFetch } from "./supabase-db.mjs";

const quiet = { sleep: async () => {}, log: () => {} };

test("retries a network failure and returns the later answer", async () => {
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    if (calls < 3) throw new TypeError("fetch failed");
    return { status: 200 };
  };
  const res = await retryingFetch({ fetcher, ...quiet })("https://x");
  assert.equal(res.status, 200);
  assert.equal(calls, 3);
});

test("retries gateway errors but hands back a normal error status at once", async () => {
  let calls = 0;
  const bad = await retryingFetch({ fetcher: async () => ({ status: (calls += 1) < 2 ? 503 : 200 }), ...quiet })("https://x");
  assert.equal(bad.status, 200);
  calls = 0;
  const notFound = await retryingFetch({ fetcher: async () => (calls += 1, { status: 404 }), ...quiet })("https://x");
  assert.equal(notFound.status, 404);
  assert.equal(calls, 1);
});

test("gives up after the last try and keeps the original error", async () => {
  let calls = 0;
  await assert.rejects(retryingFetch({ fetcher: async () => (calls += 1, Promise.reject(new TypeError("fetch failed"))), tries: 3, ...quiet })("https://x"), /fetch failed/);
  assert.equal(calls, 3);
});

test("waits longer after each failure", async () => {
  const waits = [];
  await assert.rejects(retryingFetch({ fetcher: async () => Promise.reject(new Error("down")), tries: 4, delayMs: 100, sleep: async (ms) => waits.push(ms), log: () => {} })("https://x"));
  assert.deepEqual(waits, [100, 200, 400]);
});
