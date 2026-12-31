// Demo data for the Official stores page (migration 0222).
const wait = () => new Promise((r) => setTimeout(r, 0));
const clone = (v) => JSON.parse(JSON.stringify(v));
const seed = () => [{ businessId: "b-0001", name: "Bonde Pharmacy", town: "Nairobi", all: false, brands: ["Adidas", "Nike"], items: [], note: "Authorised dealer", since: "2026-12-01T08:00:00Z" }];
let stores = seed();

/** Test helper: back to the starting demo data. */
export const resetOfficialStoresMock = () => { stores = seed(); };

const fail = (code) => Object.assign(new Error(code), { code });

export async function listOfficialStores() { await wait(); return clone(stores); }
export async function setOfficialStore(businessId, { all = false, brands = [], items = [], note = null } = {}) {
  await wait();
  const seen = new Set();
  const list = brands.map((b) => String(b).trim()).filter((b) => b && !seen.has(b.toLowerCase()) && seen.add(b.toLowerCase()));
  if (list.some((b) => b.length > 80)) throw fail("invalid_brand");
  if (list.length > 40) throw fail("too_many_brands");
  if (!all && list.length === 0 && items.length === 0) throw fail("nothing_selected");
  const old = stores.find((s) => s.businessId === businessId);
  const next = { businessId, name: old?.name ?? "Demo shop", town: old?.town ?? null, all: Boolean(all), brands: all ? [] : list.sort((a, b) => a.localeCompare(b)), items: all ? [] : [...items], note: String(note ?? "").trim() || null, since: old?.since ?? new Date().toISOString() };
  stores = old ? stores.map((s) => (s.businessId === businessId ? next : s)) : [...stores, next];
}
export async function removeOfficialStore(businessId) { await wait(); stores = stores.filter((s) => s.businessId !== businessId); }
