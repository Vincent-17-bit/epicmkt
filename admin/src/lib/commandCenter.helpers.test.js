import test from "node:test";
import assert from "node:assert/strict";
import { greeting } from "./commandCenter.js";
import { activityIconKey } from "./activity.js";

test("greeting follows the hour", () => {
  assert.equal(greeting(new Date(2026, 0, 1, 8)), "Good morning");
  assert.equal(greeting(new Date(2026, 0, 1, 14)), "Good afternoon");
  assert.equal(greeting(new Date(2026, 0, 1, 20)), "Good evening");
});

test("activityIconKey always returns a known key", () => {
  assert.ok(["payment", "application", "flag", "message", "store", "bell"].includes(activityIconKey({})));
});
