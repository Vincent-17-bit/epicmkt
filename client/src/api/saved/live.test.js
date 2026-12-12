import { beforeEach, describe, expect, it, vi } from "vitest";

// A fake database: every request waits LATENCY ms, and is written down (table, filters, when it started and ended).
const LATENCY = 40;
const log = [];
let tables = {};
let rpcs = {};
let t0 = 0;
const wait = () => new Promise((r) => setTimeout(r, LATENCY));

function builder(table) {
  const call = { table, filters: [], start: Date.now() - t0 };
  log.push(call);
  const q = {
    select: () => q,
    order: () => q,
    limit: () => q,
    range: () => q,
    in: (col, vals) => (call.filters.push(["in", col, vals]), q),
    eq: (col, val) => (call.filters.push(["eq", col, val]), q),
    maybeSingle: () => q,
    then: (ok, bad) => wait().then(() => {
      call.end = Date.now() - t0;
      const all = tables[table] ?? [];
      const rows = call.filters.reduce((acc, [op, col, v]) => acc.filter((r) => (op === "in" ? v.includes(r[col]) : r[col] === v)), all);
      return { data: rows, error: null };
    }).then(ok, bad)
  };
  return q;
}

vi.mock("../applications/supabaseClient", () => ({
  supabase: {
    from: (table) => builder(table),
    rpc: (name, args) => {
      const call = { table: `rpc:${name}`, filters: [], start: Date.now() - t0 };
      log.push(call);
      return wait().then(() => ({ data: rpcs[name]?.(args) ?? null, error: null, ...(call.end = Date.now() - t0, {}) }));
    }
  }
}));
vi.mock("../applications/serverClock.js", () => ({ isSynced: () => false, serverNow: () => Date.now() }), { virtual: true });

const { getSavedLive } = await import("./live.js");
const { invalidateOffers } = await import("../offers/live.js");

const I1 = "11111111-1111-4111-8111-111111111111";
const I2 = "22222222-2222-4222-8222-222222222222";
const B1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const T1 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const T2 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const shop = (id) => ({ id, slug: id.slice(0, 4), name: `Shop ${id.slice(0, 4)}`, category_id: null, logo_path: null, lat: null, lng: null, hours: null, exceptions: null, timezone: "Africa/Nairobi", verification_level: 0, town: "Nairobi", county: "Nairobi", delivery: null });
const item = (id, business_id, type) => ({ id, business_id, name: `Item ${id.slice(0, 2)}`, product_type_id: type, regular_price: 100, price: 100, price_type: "fixed", variants: [], has_options: false });

beforeEach(() => {
  log.length = 0;
  invalidateOffers();
  t0 = Date.now();
  tables = {
    public_businesses: [shop(B1), shop(B2)],
    public_flash_sales: [],
    public_offers: [],
    product_types: [{ id: T1, quantity_mode: "units", extras: {} }, { id: T2, quantity_mode: "none", extras: {} }]
  };
  rpcs = { public_saved_items: () => [{ id: I1, item: item(I1, B1, T1) }, { id: I2, item: item(I2, B2, T2) }] };
});

const tablesOf = () => log.map((c) => c.table);

describe("getSavedLive", () => {
  it("never reads every running sale or every offer in the marketplace", async () => {
    await getSavedLive([I1, I2], { shopIds: [B1, B2] });
    const sales = log.filter((c) => c.table === "public_flash_sales");
    const offers = log.filter((c) => c.table === "public_offers");
    expect(sales.length).toBeGreaterThan(0);
    for (const c of sales) expect(c.filters.some(([op, col]) => op === "in" && col === "item_id")).toBe(true);
    expect(offers.length).toBeGreaterThan(0);
    for (const c of offers) expect(c.filters.some(([op, col]) => op === "in" && col === "business_id")).toBe(true);
  });

  it("asks the product types once, however many types there are", async () => {
    const out = await getSavedLive([I1, I2], { shopIds: [B1, B2] });
    expect(tablesOf().filter((t) => t === "product_types")).toHaveLength(1);
    expect(out.items[I1].quantityMode).toBe("units");
    expect(out.items[I2].quantityMode).toBe("none");
  });

  it("starts the shops, sales and offers beside the items instead of after them", async () => {
    await getSavedLive([I1, I2], { shopIds: [B1, B2] });
    const rpc = log.find((c) => c.table === "rpc:public_saved_items");
    for (const name of ["public_businesses", "public_flash_sales", "public_offers"]) {
      const c = log.find((x) => x.table === name);
      expect(c.start, name).toBeLessThan(rpc.end);
    }
  });

  it("still reads a shop the saved lines did not name, afterwards, and returns the same lines", async () => {
    const out = await getSavedLive([I1, I2], { shopIds: [B1] });
    expect(Object.keys(out.items).sort()).toEqual([I1, I2].sort());
    expect(out.items[I2].business.id).toBe(B2);
    const offerReads = log.filter((c) => c.table === "public_offers").map((c) => c.filters[0][2]);
    expect(offerReads.flat().sort()).toEqual([B1, B2].sort());
  });

  it("works with no hint at all", async () => {
    const out = await getSavedLive([I1]);
    expect(out.items[I1].business.id).toBe(B1);
  });

  it("an item whose shop is not live comes back null, as before", async () => {
    tables.public_businesses = [shop(B1)];
    const out = await getSavedLive([I1, I2], { shopIds: [B1, B2] });
    expect(out.items[I1]).toBeTruthy();
    expect(out.items[I2]).toBeNull();
  });

  it("SIMULATED timing: finishes in two round trips (items, then product types); before it was three in a row, plus paging every offer", async () => {
    const started = Date.now();
    await getSavedLive([I1, I2], { shopIds: [B1, B2] });
    const took = Date.now() - started;
    // items RPC (1) then product types (2). Shops, sales and offers ride along inside the first wait.
    expect(took).toBeLessThan(LATENCY * 2.8);
    console.info(`[simulation, ${LATENCY}ms per request] saved list: ${took}ms, ${log.length} requests`);
  });
});
