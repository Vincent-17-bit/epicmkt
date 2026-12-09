// Demo data for the "Items needing a type" page (migration 0190): live items the backfill could not give a type on its own.
const wait = () => new Promise((r) => setTimeout(r, 0));
const clone = (v) => JSON.parse(JSON.stringify(v));

const seed = () => [
  { itemId: "i1", itemName: "Mystery thing", reason: "no_match", candidates: [], status: "pending", created_at: "2026-11-10T08:00:00Z", typeId: null, businessId: "s1", businessName: "Mobile Hub", categoryId: "electronics" },
  { itemId: "i2", itemName: "Shirt", reason: "several_match", candidates: ["clothing", "laundry-by-item"], status: "pending", created_at: "2026-11-11T08:00:00Z", typeId: null, businessId: "s2", businessName: "Little Ones", categoryId: "kids" },
  { itemId: "i3", itemName: "Bread 400g", reason: "needs_details", candidates: ["bread"], status: "pending", created_at: "2026-11-12T08:00:00Z", typeId: null, businessId: "s3", businessName: "Corner Bakery", categoryId: "food" }
];
let rows = seed();
const types = [{ id: "other", name: "Other" }, { id: "clothing", name: "Clothing" }, { id: "laundry-by-item", name: "Laundry by item" }, { id: "bread", name: "Bread", needsDetails: true },
  // the ids the other demo pages offer, so the page works with the shared type list in local development
  { id: "phone", name: "Phone" }, { id: "wearable", name: "Wearable" }, { id: "cot", name: "Cot" }];
/** The demo type list for the picker (the live page uses the same list as Type requests). */
export const listReviewTypes = async () => { await wait(); return clone(types.map(({ id, name }) => ({ id, name }))); };

/** Test helper: back to the starting demo data. */
export const resetItemTypeReviewMock = () => { rows = seed(); };

const fail = (code) => Object.assign(new Error(code), { code });
export async function listItemTypeReview(status = "pending") {
  await wait();
  return clone(rows.filter((r) => status === "all" || r.status === status));
}
export async function resolveItemTypeReview(itemId, typeId) {
  await wait();
  const t = types.find((x) => x.id === typeId);
  if (!t) throw fail("unknown_product_type");
  const r = rows.find((x) => x.itemId === itemId);
  if (!r) throw fail("review_not_found");
  if (r.status !== "pending") throw fail("review_closed");
  if (t.needsDetails) throw fail("publish_blocked");
  r.status = "resolved"; r.typeId = typeId;
}
export async function dismissItemTypeReview(itemId, note = null) {
  await wait();
  const r = rows.find((x) => x.itemId === itemId);
  if (!r) throw fail("review_not_found");
  if (r.status !== "pending") throw fail("review_closed");
  r.status = "dismissed"; r.note = note;
}
