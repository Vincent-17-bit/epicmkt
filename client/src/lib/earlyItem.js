// The item page used to load the whole store first (every item, deals, gallery, staff...) and only then ask for the item. The two do not
// depend on each other, so ItemPage starts the item read the moment it renders, and ItemDetail takes that answer instead of asking again.
// It is used once and only while fresh; a failed early read is dropped, so the normal read runs and reports the real error.
import { items } from "../api/index.js";

const FRESH_MS = 15_000;
const pending = new Map();

export function startEarlyItem(slug, itemId) {
  if (!slug || !itemId || typeof items.getDetail !== "function") return;
  const key = `${slug}/${itemId}`;
  if (pending.has(key) && Date.now() - pending.get(key).at < FRESH_MS) return;
  let promise;
  try { promise = Promise.resolve(items.getDetail(itemId, { businessId: slug })); } catch (e) { promise = Promise.reject(e); }
  promise.catch(() => {});
  pending.set(key, { at: Date.now(), promise });
}

export async function takeEarlyItem(slug, itemId) {
  const key = `${slug}/${itemId}`;
  const found = pending.get(key);
  pending.delete(key);
  if (!found || Date.now() - found.at >= FRESH_MS) return null;
  try { return await found.promise; } catch { return null; }
}
