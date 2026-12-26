import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const text = await readFile(new URL("../../.github/workflows/warm-image-search.yml", import.meta.url), "utf8");

test("pings every five minutes and can be started by hand", () => {
  assert.match(text, /schedule:\s*\n\s*- cron: "\*\/5 \* \* \* \*"/);
  assert.match(text, /workflow_dispatch:/);
});

test("a failed ping never fails the run, so it sends no failure email", () => {
  assert.match(text, /continue-on-error: true/);
  assert.match(text, /\|\| true/);
});

test("uses no secrets, has read-only repo access and never overlaps itself", () => {
  assert.equal(/secrets\./.test(text), false);
  assert.match(text, /permissions:\s*\n\s*contents: read/);
  assert.match(text, /concurrency:\s*\n\s*group: warm-image-search\s*\n\s*cancel-in-progress: true/);
});

test("sends the packed warm-up photo and asks for the search too", () => {
  assert.match(text, /application\/x-epic-views/);
  assert.match(text, /--data-binary @scripts\/warm-view\.bin/);
  assert.match(text, /\/api\/image-embed\?find=first/);
});
