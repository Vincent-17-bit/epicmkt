import { test } from "node:test";
import assert from "node:assert/strict";
import { IDLE_LIMIT_MS, IDLE_WARN_MS, idleState, sessionWentStale, writeLastActive } from "./idle.js";

test("active until the warning, then warning with a countdown, then expired", () => {
  assert.equal(idleState(1000, 1000).phase, "active");
  assert.equal(idleState(IDLE_WARN_MS - 1, 0).phase, "active");
  const warn = idleState(IDLE_WARN_MS, 0);
  assert.equal(warn.phase, "warning");
  assert.equal(warn.secondsLeft, 120);
  assert.equal(idleState(IDLE_LIMIT_MS - 1000, 0).secondsLeft, 1);
  assert.equal(idleState(IDLE_LIMIT_MS, 0).phase, "expired");
});

test("a clock that moved backwards counts as no idle time", () => {
  assert.equal(idleState(0, 5000).phase, "active");
});

test("a saved session goes stale only after the full idle limit", () => {
  const saved = new Map();
  const store = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) };
  assert.equal(sessionWentStale(1_000_000, store), false, "nothing recorded yet");
  writeLastActive(1_000_000, store);
  assert.equal(sessionWentStale(1_000_000 + IDLE_LIMIT_MS - 1, store), false);
  assert.equal(sessionWentStale(1_000_000 + IDLE_LIMIT_MS, store), true);
});

test("blocked storage never signs anyone out by itself", () => {
  const broken = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); } };
  writeLastActive(1, broken);
  assert.equal(sessionWentStale(10 * IDLE_LIMIT_MS, broken), false);
});
