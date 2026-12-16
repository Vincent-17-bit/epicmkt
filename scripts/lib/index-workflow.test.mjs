import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const file = new URL("../../.github/workflows/index-images.yml", import.meta.url);
const text = await readFile(file, "utf8");

test("runs every six hours, off the top of the hour, and can be started by hand", () => {
  assert.match(text, /schedule:\s*\n\s*- cron: "17 \*\/6 \* \* \*"/);
  assert.match(text, /workflow_dispatch:/);
});

test("indexes new photos, adds copies and prunes removed photos", () => {
  assert.match(text, /node scripts\/index-product-images\.mjs --augment --prune/);
});

test("never runs two indexers at once", () => {
  assert.match(text, /concurrency:\s*\n\s*group: index-images\s*\n\s*cancel-in-progress: false/);
});

test("takes the service key only from a repository secret and has read-only repo access", () => {
  assert.match(text, /SUPABASE_SERVICE_ROLE_KEY: \$\{\{ secrets\.SUPABASE_SERVICE_ROLE_KEY \}\}/);
  assert.match(text, /permissions:\s*\n\s*contents: read/);
  assert.equal(/eyJ[A-Za-z0-9_-]{20,}/.test(text), false);
  assert.equal(/sb_secret_/.test(text), false);
});

test("the public values come from repository variables", () => {
  assert.match(text, /SUPABASE_URL: \$\{\{ vars\.SUPABASE_URL \}\}/);
  assert.match(text, /VITE_CLOUDINARY_CLOUD_NAME: \$\{\{ vars\.VITE_CLOUDINARY_CLOUD_NAME \}\}/);
});

test("caches the model between nights", () => {
  assert.match(text, /node_modules\/@huggingface\/transformers\/\.cache/);
});

test("adds colours and tags after the photos are embedded", () => {
  assert.match(text, /node scripts\/index-product-images\.mjs[^\n]*\n(?:[^\n]*\n){4}\s+- run: node scripts\/index-image-attributes\.mjs/);
});
