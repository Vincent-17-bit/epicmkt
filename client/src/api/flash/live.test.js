import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLatency } from "@epicmkt/backend";
import { saleRow } from "../../test/fakeSupabase.js";
import * as mock from "./mock.js";
import "../applications/supabaseClient"; // builds the fake now; the app code loads the client lazily
import * as live from "./live.js";
import { invalidateSnapshot } from "./snapshot.js";
import { resetClock, syncServerTime } from "../../lib/clock.js";

const fake = vi.hoisted(() => ({ current: null }));
vi.mock("../applications/supabaseClient", async () => {
  const { createFakeSupabase } = await import("../../test/fakeSupabase.js");
  fake.current = createFakeSupabase();
  return { supabase: fake.current.client };
});

vi.mock("../index.js", () => ({
  getServerTime: async () => (await import("./live.js")).getServerTime()
}));

const HOUR = 3600000;
const A = "10000000-0000-0000-0000-00000000000a";
const B = "10000000-0000-0000-0000-00000000000b";

const row = (n, over = {}) =>
  saleRow({
    id: `00000000-0000-0000-0000-00000000010${n}`,
    item_id: `20000000-0000-0000-0000-00000000010${n}`,
    item_name: `Item ${n}`,
    ...over
  });

const db = () => fake.current.state;

beforeEach(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://x.supabase.co");
  setLatency(0);
  resetClock();
  invalidateSnapshot();
  db().sales = [];
  db().items = [];
  db().businesses = [];
  db().failing = null;
  db().failWhen = null;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const keys = (value) => Object.keys(value).sort();

describe("flash adapters", () => {
  it("mock and live expose the same functions", () => {
    for (const name of ["getServerTime", "list", "getForItem", "facets"]) {
      expect(typeof mock[name], `mock ${name}`).toBe("function");
      expect(typeof live[name], `live ${name}`).toBe("function");
    }
  });

  it("live entries have exactly the shape the mock returns", async () => {
    const reference = (await mock.list({ limit: 1 })).items[0];
    db().sales = [row(1)];
    const result = await live.list();
    const entry = result.items[0];
    expect(keys(result)).toEqual(keys(await mock.list({ limit: 1 })));
    expect(keys(entry)).toEqual(keys(reference));
    for (const part of ["sale", "item", "pricing", "business"]) expect(keys(entry[part]), part).toEqual(keys(reference[part]));
    expect(keys(await live.facets())).toEqual(keys(await mock.facets()));
    expect(typeof (await live.getServerTime()).now).toBe("string");
    expect(keys(await mock.getServerTime())).toEqual(["now"]);
  });

  it("returns the prices computed by the server, as numbers", async () => {
    db().sales = [row(1, { discount_value: "20.00" })];
    const { sale, pricing, item, business } = (await live.list()).items[0];
    expect(pricing).toMatchObject({ regularPrice: 1000, salePrice: 800, savings: 200, discountPercent: 20 });
    expect(sale.discount).toEqual({ type: "percent", value: 20 });
    expect(item).toMatchObject({ id: "20000000-0000-0000-0000-000000000101", regularPrice: 1000, status: "listed" });
    expect(business).toMatchObject({ slug: "shop-a", townSlug: "maseno", verified: true });
  });

  it("never returns a sale whose end has passed, whatever the cache holds", async () => {
    const now = Date.now();
    db().sales = [row(1, { ends_at: new Date(now + 5000).toISOString() }), row(2, { ends_at: new Date(now + HOUR).toISOString() })];
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    await syncServerTime();
    expect((await live.list()).total).toBe(2);
    vi.setSystemTime(now + 6000);
    expect((await live.list()).items.map((e) => e.item.name)).toEqual(["Item 2"]);
    expect(await live.getForItem("20000000-0000-0000-0000-000000000101")).toBeNull();
    expect((await live.facets()).total).toBe(1);
  });

  it.each([
    ["ahead", 2 * HOUR],
    ["behind", -2 * HOUR]
  ])("a device %s of the server sees the same live sales, even before the clock sync answers", async (_label, skew) => {
    const real = Date.now();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(real + skew);
    db().serverNow = real;
    db().sales = [row(1, { now: real, ends_at: new Date(real + HOUR).toISOString() }), row(2, { now: real, ends_at: new Date(real - 60000).toISOString() })];
    const result = await live.list();
    expect(result.items.map((e) => e.item.name)).toEqual(["Item 1"]);
    expect(Math.abs(result.items[0].remainingMs - HOUR)).toBeLessThan(1000);
    db().serverNow = null;
  });

  it("after the clock sync a device that is ahead drops a sale exactly when the server does", async () => {
    const real = Date.now();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(real + 2 * HOUR);
    db().serverNow = real;
    db().sales = [row(1, { ends_at: new Date(real + 10000).toISOString() })];
    await syncServerTime();
    expect((await live.list()).total).toBe(1);
    vi.setSystemTime(real + 2 * HOUR + 11000);
    db().serverNow = real + 11000;
    expect((await live.list()).total).toBe(0);
    db().serverNow = null;
  });

  it("filters, sorts and pages like the mock", async () => {
    const now = Date.now();
    db().sales = [
      row(1, { now, ends_at: new Date(now + 30 * 60000).toISOString(), sale_price: "900.00", discount_percent: "10", business_category_id: "tailors", business_town: "Kisumu", business_slug: "t-one", business_lat: -0.09, business_lng: 34.76, business_id: B }),
      row(2, { now, ends_at: new Date(now + 5 * HOUR).toISOString(), sale_price: "500.00", business_id: A }),
      row(3, { ends_at: new Date(now + 30 * HOUR).toISOString(), sale_price: "300.00", business_id: A, starts_at: new Date(now - 100000).toISOString() })
    ];
    const names = async (params) => (await live.list(params)).items.map((e) => e.item.name);
    expect(await names({})).toEqual(["Item 1", "Item 2", "Item 3"]);
    expect(await names({ endsWithin: "1h" })).toEqual(["Item 1"]);
    expect(await names({ endsWithin: "24h" })).toEqual(["Item 1", "Item 2"]);
    expect(await names({ categoryId: "tailors" })).toEqual(["Item 1"]);
    expect(await names({ town: "kisumu" })).toEqual(["Item 1"]);
    expect(await names({ businessId: "shop-a" })).toEqual(["Item 2", "Item 3"]);
    expect(await names({ businessId: A })).toEqual(["Item 2", "Item 3"]);
    expect(db().calls.at(-1)).toBe("public_flash_sales");
    expect(await names({ minPrice: 400 })).toEqual(["Item 1", "Item 2"]);
    expect(await names({ maxPrice: 400 })).toEqual(["Item 3"]);
    expect(await names({ sort: "newest" })).toEqual(["Item 3", "Item 1", "Item 2"]);
    expect(await names({ sort: "nearest", origin: { lat: -0.09, lng: 34.76 } })).toEqual(["Item 1", "Item 2", "Item 3"]);
    const page = await live.list({ limit: 2, offset: 2 });
    expect(page.items.map((e) => e.item.name)).toEqual(["Item 3"]);
    expect(page.total).toBe(3);
  });

  it("counts facets from the same rows as the list", async () => {
    db().sales = [row(1), row(2, { business_category_id: "tailors", business_town: "Kisumu" }), row(3)];
    const facets = await live.facets();
    expect(facets.total).toBe((await live.list({ limit: 50 })).total);
    expect(facets.categories).toEqual([{ id: "barbershops", count: 2 }, { id: "tailors", count: 1 }]);
    expect(facets.towns).toEqual([{ slug: "kisumu", name: "Kisumu", count: 1 }, { slug: "maseno", name: "Maseno", count: 2 }]);
  });

  it("shares one request between simultaneous callers", async () => {
    db().sales = [row(1)];
    db().calls = [];
    await Promise.all([live.list(), live.facets(), live.list({ sort: "newest" })]);
    expect(db().calls.filter((c) => c === "public_flash_sales")).toHaveLength(1);
  });

  it("asks for one item's sale on its own instead of reading every shop's sales", async () => {
    db().sales = [row(1)];
    db().calls = [];
    await live.getForItem("x");
    expect(db().calls.filter((c) => c === "public_flash_sales")).toHaveLength(1);
    await live.list(); // the all-shops snapshot was not warmed by the single-item read
    expect(db().calls.filter((c) => c === "public_flash_sales")).toHaveLength(2);
  });

  it("reports a missing view as an error instead of inventing data", async () => {
    db().failing = { code: "PGRST205", message: "Could not find the table 'public.public_flash_sales'" };
    await expect(live.list()).rejects.toMatchObject({ name: "FlashApiError", code: "PGRST205" });
    await expect(live.facets()).rejects.toMatchObject({ code: "PGRST205" });
    await expect(live.getServerTime()).rejects.toMatchObject({ code: "PGRST205" });
  });
});

describe("live item and business pages", () => {
  const itemRow = (over = {}) => ({
    id: "20000000-0000-0000-0000-000000000101",
    business_id: A,
    name: "Fade and beard",
    description: "Sharp cut",
    section: "Cuts",
    price: "1000.00",
    price_max: null,
    price_type: "fixed",
    unit: null,
    availability: "available",
    sort: 0,
    created_at: "2026-10-01T00:00:00Z",
    image_paths: [`${A}/fade.webp`],
    ...over
  });
  const bizRow = (over = {}) => ({
    id: A,
    slug: "shop-a",
    name: "Shop A",
    category_id: "barbershops",
    plan_key: "standard",
    verification_level: "verified",
    tagline: null,
    description: "Cuts",
    phone: "+254712345678",
    whatsapp: "+254712345678",
    socials: {},
    county: "Kisumu",
    town: "Maseno",
    address: "Main St",
    lat: -0.0058,
    lng: 34.6,
    logo_path: null,
    cover_path: null,
    tags: ["fade"],
    hours: { mon: ["08:00", "18:00"] },
    created_at: "2026-09-01T00:00:00Z",
    ...over
  });

  it("shows the sale while it runs and the regular price once it is gone", async () => {
    db().items = [itemRow()];
    db().businesses = [bizRow()];
    db().sales = [row(1, { item_id: "20000000-0000-0000-0000-000000000101", business_id: A })];
    const during = await live.getItemDetail("20000000-0000-0000-0000-000000000101", { businessId: "shop-a" });
    expect(during.flash.sale.id).toBe("00000000-0000-0000-0000-000000000101");
    expect(during.pricing).toMatchObject({ regularPrice: 1000, salePrice: 800 });
    db().sales = [];
    invalidateSnapshot();
    const after = await live.getItemDetail("20000000-0000-0000-0000-000000000101", { businessId: A });
    expect(after.flash).toBeNull();
    expect(after.pricing).toMatchObject({ regularPrice: 1000, salePrice: 1000, savings: 0, discountPercent: 0 });
    expect(after.images[0].url).toBe(`https://x.supabase.co/storage/v1/object/public/seller-media/${A}/fade.webp`);
  });

  it("answers NotFound for ids it does not own", async () => {
    await expect(live.getItemDetail("fade-and-beard")).rejects.toMatchObject({ name: "NotFoundError" });
    await expect(live.getItemDetail("20000000-0000-0000-0000-0000000009ff")).rejects.toMatchObject({ name: "NotFoundError" });
    db().items = [itemRow()];
    db().businesses = [bizRow()];
    await expect(live.getItemDetail("20000000-0000-0000-0000-000000000101", { businessId: "other-shop" })).rejects.toMatchObject({ name: "NotFoundError" });
    await expect(live.getBusiness("nobody")).rejects.toMatchObject({ name: "NotFoundError" });
    await expect(live.resolveShortcode("nobody")).rejects.toMatchObject({ name: "NotFoundError" });
  });

  it("reads a big store's first page with the store and the rest afterwards, and starts the id-only reads at once", async () => {
    db().businesses = [bizRow()];
    db().items = Array.from({ length: 130 }, (_, n) => itemRow({ id: `20000000-0000-0000-0000-${String(1000 + n).padStart(12, "0")}`, name: `Item ${n}`, sort: n }));
    const seen = [];
    const business = await live.getBusiness("shop-a", null, { onRow: (r) => seen.push(r.id) });
    expect(seen).toHaveLength(1);
    expect(business.services).toHaveLength(120);
    expect(business.hasMoreItems).toBe(true);
    const rest = await live.getBusinessMoreItems(business.id);
    expect(rest).toHaveLength(10);
    expect(new Set([...business.services, ...rest].map((s) => s.id)).size).toBe(130);
    expect(await live.getBusinessMoreItems(business.id)).toEqual([]);
  });

  it("a small store comes whole with the store and has nothing more to read", async () => {
    db().items = [itemRow()];
    db().businesses = [bizRow()];
    const business = await live.getBusiness("shop-a");
    expect(business.hasMoreItems).toBe(false);
    expect(await live.getBusinessMoreItems(business.id)).toEqual([]);
  });

  it("builds a business page with its items", async () => {
    db().items = [itemRow(), itemRow({ id: "20000000-0000-0000-0000-000000000102", name: "Wash", price: "200.00", image_paths: [] })];
    db().businesses = [bizRow()];
    const business = await live.getBusiness("shop-a");
    expect(business).toMatchObject({ id: A, slug: "shop-a", shortcode: "shop-a", area: "Maseno", plan: "standard", verified: true, offers: [], gallery: [] });
    expect(business.services.map((s) => [s.name, s.priceKes])).toEqual([["Fade and beard", 1000], ["Wash", 200]]);
    expect(business.category?.id).toBe("barbershops");
    expect(business.services[1].imageUrl).toBeNull();
    expect(await live.resolveShortcode("shop-a")).toEqual({ slug: "shop-a" });
  });

  it("ranks Store Selective with live deals first", async () => {
    db().items = [itemRow(), itemRow({ id: "20000000-0000-0000-0000-000000000102", name: "Wash", section: "Cuts" }), itemRow({ id: "20000000-0000-0000-0000-000000000103", name: "Dye", section: "Color" })];
    db().businesses = [bizRow()];
    db().sales = [row(3, { item_id: "20000000-0000-0000-0000-000000000103", business_id: A })];
    const rows = await live.getStoreSelective("shop-a", { excludeItemId: "20000000-0000-0000-0000-000000000101" });
    expect(rows.map((r) => r.name)).toEqual(["Wash", "Dye"]);
    expect(rows[1].flash).not.toBeNull();
    expect(rows[0].flash).toBeNull();
  });

  describe("getSimilarItems", () => {
    const C = "10000000-0000-0000-0000-00000000000c";
    const D = "10000000-0000-0000-0000-00000000000d";
    const SEED = "20000000-0000-0000-0000-000000000101";
    const id = (n) => `20000000-0000-0000-0000-0000000002${String(n).padStart(2, "0")}`;
    const setup = () => {
      db().businesses = [
        bizRow({ category_id: "bakeries" }),
        bizRow({ id: B, slug: "shop-b", name: "Shop B", category_id: "bakeries", tags: ["fresh"] }),
        bizRow({ id: C, slug: "shop-c", name: "Shop C", category_id: "supermarkets", lat: -0.4, lng: 34.9 }),
        bizRow({ id: D, slug: "cake-house", name: "Cake House", category_id: "bakeries" })
      ];
    };
    const seedItem = (over = {}) => itemRow({ name: "Brown Bread 400g", section: "Bakery", price: "70.00", ...over });
    const at = (n, store, over = {}) => itemRow({ id: id(n), business_id: store, name: "Bread", section: "Bakery", price: "70.00", ...over });
    // What the SQL function does, coarsely: a word match on the terms it is given, or the same section, from other stores.
    const net = ({ p_terms }) =>
      db().items.filter((r) => r.business_id !== A && (p_terms.some((t) => new RegExp(`\\b${t}\\b`, "i").test(r.name)) || String(r.section ?? "").toLowerCase() === "bakery"));
    const heavy = (table) => db().calls.filter((c) => c === table).length;

    it("finds the same kind of item in any other store, whatever its category, never the current store or item, and never a different kind", async () => {
      setup();
      db().items = [
        seedItem(),
        itemRow({ id: "20000000-0000-0000-0000-000000000102", name: "Wholemeal loaf", section: "Bakery" }),
        at(1, B, { name: "Wheat loaf" }),
        at(2, C, { name: "White bread 800g", section: "Food" }),
        at(3, D, { name: "Chocolate cake" }),
        at(4, D, { name: "Cupcake" }),
        at(5, C, { name: "Milk", section: "Dairy" })
      ];
      const rows = await live.getSimilarItems(SEED);
      expect(rows.map((r) => r.id)).toEqual([id(1), id(2)]);
      expect(rows[0].business).toMatchObject({ id: B, slug: "shop-b", name: "Shop B" });
    });

    it("does not fall back to other stores of the same category when there are few real matches", async () => {
      setup();
      db().items = [seedItem(), ...[1, 2, 3, 4, 5].map((n) => at(n, D, { name: `Cake ${n}`, section: "Cakes", price: "70.00" })), at(6, C, { name: "Sneakers", section: "Men" })];
      expect(await live.getSimilarItems(SEED)).toEqual([]);
    });

    it("returns a short row rather than padding it with things of another kind", async () => {
      setup();
      db().items = [seedItem(), at(1, B, { name: "Wheat loaf" }), at(2, C, { name: "Chocolate cake" }), at(3, D, { name: "Tea", section: "Drinks" })];
      expect((await live.getSimilarItems(SEED, { limit: 12 })).map((r) => r.id)).toEqual([id(1)]);
    });

    it("shows nothing for an item with no head noun and no section: no signal, no row", async () => {
      setup();
      db().items = [itemRow({ name: "Item", section: null }), at(1, B), at(2, C)];
      expect(await live.getSimilarItems(SEED)).toEqual([]);
    });

    it("ranks the same product first, then the same section, then shared words and the closest price, and puts a running sale's price on the item", async () => {
      setup();
      db().items = [
        seedItem(),
        at(1, B, { name: "Bread", section: "Care", price: "70.00" }),
        at(2, B, { name: "Bread", section: "Bakery", price: "9000.00" }),
        at(3, C, { name: "Brown bread", section: "bakery", price: "75.00" })
      ];
      db().sales = [row(3, { item_id: id(3), business_id: C, regular_price: "75.00", sale_price: "60.00" })];
      const rows = await live.getSimilarItems(SEED, { limit: 3 });
      expect(rows.map((r) => r.id)).toEqual([id(3), id(2), id(1)]);
      expect(rows[0].pricing.salePrice).toBe(60);
      expect(rows[0].flash).not.toBeNull();
    });

    it("prefers a nearer store when everything else ties", async () => {
      setup();
      db().items = [seedItem(), at(1, C), at(2, B)];
      db().businesses[1].lat = -0.0059;
      db().businesses[1].lng = 34.6001;
      const rows = await live.getSimilarItems(SEED, { origin: { lat: -0.0058, lng: 34.6 } });
      expect(rows.map((r) => r.id)).toEqual([id(2), id(1)]);
    });

    it("gives about half the row to different featured stores that have the item, alternating with the rest", async () => {
      const shop = (n, over = {}) => ({ ...bizRow(), id: `10000000-0000-0000-0000-0000000001${n}`, slug: `shop-${n}`, name: `Shop ${n}`, ...over });
      db().businesses = [bizRow(), shop(1, { plan_key: "premium" }), shop(2, { plan_key: "premium" }), shop(3), shop(4), shop(5)];
      const bread = (n, k, over = {}) => at(10 * n + k, `10000000-0000-0000-0000-0000000001${n}`, over);
      db().items = [seedItem(), bread(1, 1), bread(1, 2), bread(1, 3), bread(2, 1), bread(3, 1), bread(4, 1), bread(5, 1)];
      const rows = await live.getSimilarItems(SEED, { limit: 4 });
      expect(rows).toHaveLength(4);
      expect(rows.map((r) => r.business.featured)).toEqual([true, false, true, false]);
      expect(new Set(rows.map((r) => r.business.id)).size).toBe(4);
    });

    it("is empty for unknown ids, a lone store, and non-live ids, and does not ask for the heavy fields", async () => {
      setup();
      db().items = [seedItem()];
      expect(await live.getSimilarItems("fade-and-beard")).toEqual([]);
      expect(await live.getSimilarItems("20000000-0000-0000-0000-0000000009ff")).toEqual([]);
      db().selects = [];
      expect(await live.getSimilarItems(SEED)).toEqual([]);
      db().items = [seedItem(), at(1, B, { highlights: ["x"], specs: [{ label: "a", value: "b" }] })];
      db().selects = [];
      expect(await live.getSimilarItems(SEED)).toHaveLength(1);
      for (const [table, columns] of db().selects.filter(([t]) => t === "public_items")) for (const name of ["highlights", "specs", "includes", "terms"]) expect(columns, `${table} ${name}`).not.toContain(name);
    });

    it("throws when the items cannot be read (the API entry turns that into an empty row)", async () => {
      setup();
      db().items = [seedItem(), at(1, B)];
      db().failing = { message: "down" };
      await expect(live.getSimilarItems(SEED)).rejects.toThrow();
    });

    describe("with the database function (migration 0069)", () => {
      beforeEach(() => {
        db().rpc = {};
        db().calls = [];
      });

      it("asks once, with the head-noun forms, and takes no other item search (only the seed: the type comes back on the rows)", async () => {
        setup();
        db().items = [seedItem(), at(1, B, { name: "Wheat loaf" }), at(2, C, { name: "White bread", section: "Food" })];
        const asked = [];
        db().rpc.similar_item_candidates = (args) => (asked.push(args), net(args));
        const rows = await live.getSimilarItems(SEED);
        expect(rows.map((r) => r.id)).toEqual([id(1), id(2)]);
        expect(asked).toHaveLength(1);
        expect(asked[0].p_item_id).toBe(SEED);
        for (const word of ["bread", "breads", "loaf", "loaves"]) expect(asked[0].p_terms).toContain(word);
        expect(asked[0].p_limit).toBeGreaterThan(0);
        expect(heavy("public_items")).toBe(1); // the seed only; no second read for the product types
      });

      it("uses the product type as evidence: the same type joins names the vocabulary cannot read, a different type cancels a shared section", async () => {
        setup();
        db().items = [
          seedItem({ name: "Zuri 5", section: "Gadgets", product_type_id: "phone" }),
          at(1, B, { name: "Omega 9", section: "Elsewhere", product_type_id: "phone" }),
          at(2, B, { name: "Omega 9", section: "Gadgets", product_type_id: "tablet" }),
          at(3, C, { name: "Omega 9", section: "Gadgets" })
        ];
        db().rpc.similar_item_candidates = () => db().items.filter((r) => r.business_id !== A);
        expect((await live.getSimilarItems(SEED)).map((r) => r.id)).toEqual([id(1)]);
      });

      it("still ranks by name and section when the rows carry no product type (a database without migration 0143)", async () => {
        setup();
        db().items = [seedItem(), at(1, B, { name: "Wheat loaf", product_type_id: "bread" }), at(2, C, { name: "Omega 9", section: "Elsewhere", product_type_id: "phone" })];
        const strip = (rows) => rows.map(({ product_type_id, ...rest }) => rest);
        db().rpc.similar_item_candidates = (args) => strip(net(args));
        expect((await live.getSimilarItems(SEED)).map((r) => r.id)).toEqual([id(1)]);
        expect(db().calls.filter((c) => c === "public_items")).toHaveLength(1); // no second read
      });

      it("takes the type from the returned rows: two same-type names with no common word match, a different type does not", async () => {
        setup();
        db().items = [
          seedItem({ name: "Zuri 5", section: "Gadgets", product_type_id: "phone" }),
          at(1, B, { name: "Omega 9", section: "Elsewhere", product_type_id: "phone" }),
          at(2, C, { name: "Omega 9", section: "Gadgets", product_type_id: "tablet" })
        ];
        db().rpc.similar_item_candidates = () => db().items.filter((r) => r.business_id !== A);
        expect((await live.getSimilarItems(SEED)).map((r) => r.id)).toEqual([id(1)]);
        expect(db().calls.filter((c) => c === "public_items")).toHaveLength(1);
      });

      it("still applies the relevance gate to whatever the database returns", async () => {
        setup();
        db().items = [seedItem(), at(1, B, { name: "Wheat loaf" }), at(2, D, { name: "Chocolate cake" }), at(3, D, { name: "Cupcake" })];
        db().rpc.similar_item_candidates = () => db().items.filter((r) => r.business_id !== A);
        expect((await live.getSimilarItems(SEED)).map((r) => r.id)).toEqual([id(1)]);
      });

      it("never shows the current item or store, even if the function returned them", async () => {
        setup();
        db().items = [seedItem(), itemRow({ id: "20000000-0000-0000-0000-000000000102", name: "Bread", section: "Bakery" }), at(1, B), at(2, C)];
        db().rpc.similar_item_candidates = () => db().items;
        expect((await live.getSimilarItems(SEED)).map((r) => r.id).sort()).toEqual([id(1), id(2)]);
      });

      it("treats a database error other than a missing function as an error, not a reason to fall back", async () => {
        setup();
        db().items = [seedItem(), at(1, B)];
        db().rpc.similar_item_candidates = () => ({ error: { code: "57014", message: "statement timeout" } });
        await expect(live.getSimilarItems(SEED)).rejects.toThrow();
        expect(heavy("public_items")).toBe(1);
      });

      it("carries the abort signal to every read", async () => {
        setup();
        db().items = [seedItem(), at(1, B)];
        const controller = new AbortController();
        db().rpc.similar_item_candidates = (args) => {
          controller.abort();
          return net(args);
        };
        await expect(live.getSimilarItems(SEED, { signal: controller.signal })).rejects.toThrow(/abort/i);
        await expect(live.getSimilarItems(SEED, { signal: AbortSignal.abort() })).rejects.toThrow(/abort/i);
      });
    });

    it("falls back to the item queries when the function is not deployed yet, and the gate still holds", async () => {
      setup();
      db().rpc = {};
      db().calls = [];
      db().items = [seedItem(), at(1, B, { name: "Wheat loaf" }), at(2, D, { name: "Chocolate cake" })];
      expect((await live.getSimilarItems(SEED)).map((r) => r.id)).toEqual([id(1)]);
      expect(db().calls).toContain("similar_item_candidates");
      expect(heavy("public_items")).toBeGreaterThan(1);
    });
  });

  describe("getRelatedPage (Recommended with this item, C19)", () => {
    const C = "10000000-0000-0000-0000-00000000000c";
    const SEED = "20000000-0000-0000-0000-000000000101";
    const id = (n) => `20000000-0000-0000-0000-0000000003${String(n).padStart(2, "0")}`;
    const setup = () => {
      db().businesses = [bizRow(), bizRow({ id: B, slug: "shop-b", name: "Shop B" }), bizRow({ id: C, slug: "shop-c", name: "Shop C" })];
      db().rpc = {};
      db().calls = [];
    };
    const at = (n, store, over = {}) => itemRow({ id: id(n), business_id: store, name: `Thing ${n}`, price: "100.00", ...over });
    // The candidate shape related_item_candidates returns (migration 0109).
    const cand = (r, typeId) => ({ id: r.id, businessId: r.business_id, productTypeId: typeId, departmentId: null, name: r.name, price: Number(r.price), availability: "available", createdAt: "2026-11-01T00:00:00Z" });

    it("ranks the database candidates with the relations, keeps 1 in 5 from this shop, and pages without repeats", async () => {
      setup();
      const others = Array.from({ length: 6 }, (_, k) => at(k + 1, k % 2 ? B : C, { name: `Phone case ${k + 1}` }));
      const mine = at(9, A, { name: "Screen protector" });
      db().items = [itemRow({ name: "Galaxy A15" }), ...others, mine];
      const asked = [];
      db().rpc.related_item_candidates = (args) => {
        asked.push(args);
        return {
          item: { id: SEED, businessId: A, productTypeId: "phone", departmentId: null, name: "Galaxy A15" },
          relations: [{ fromKind: "type", fromId: "phone", toKind: "type", toId: "case", weight: 10 }, { fromKind: "type", fromId: "phone", toKind: "type", toId: "protector", weight: 2 }],
          candidates: [...others.map((r) => cand(r, "case")), cand(mine, "protector")]
        };
      };
      const page = await live.getRelatedPage(SEED, { page: 1, pageSize: 5 });
      expect(asked[0]).toEqual({ p_item_id: SEED, p_limit: 200 });
      expect(page).toMatchObject({ page: 1, pageSize: 5, hasMore: true, total: 7 });
      expect(page.items).toHaveLength(5);
      expect(page.items.filter((r) => r.fromThisShop).map((r) => r.id)).toEqual([id(9)]);
      expect(page.items[0]).toMatchObject({ business: { slug: expect.any(String), name: expect.any(String) } });
      const next = await live.getRelatedPage(SEED, { page: 2, pageSize: 5 });
      expect(next.items.filter((x) => page.items.some((p) => p.id === x.id))).toEqual([]);
      expect(next.hasMore).toBe(false);
    });

    it("an item with no product type finds what goes with it by name: pilau finds sodas and juice, never another pilau", async () => {
      setup();
      const pilau = itemRow({ name: "Chicken pilau" });
      const soda = at(1, B, { name: "Coca-Cola 500ml" });
      const juice = at(2, C, { name: "Fresh mango juice" });
      const other = at(3, B, { name: "Beef pilau" });
      const mine = at(4, A, { name: "Fanta Orange 500ml" });
      const ugali = at(5, A, { name: "Ugali and fish" });
      db().items = [pilau, soda, juice, other, mine, ugali];
      db().rpc.related_item_candidates = () => null;
      const asked = [];
      db().rpc.similar_item_candidates = (args) => {
        asked.push(args);
        return [soda, juice, other];
      };
      const page = await live.getRelatedPage(SEED, { page: 1, pageSize: 10, seed: "visit" });
      expect(asked[0].p_terms).toEqual(expect.arrayContaining(["soda", "juice", "water"]));
      expect(page.items.map((r) => r.name).sort()).toEqual(["Coca-Cola 500ml", "Fanta Orange 500ml", "Fresh mango juice"]);
      expect(page.items.find((r) => r.name === "Fanta Orange 500ml").fromThisShop).toBe(true);
    });

    it("a medicine asks for nothing and has nothing", async () => {
      setup();
      db().items = [itemRow({ name: "Paracetamol 500mg" }), at(1, B, { name: "Coca-Cola 500ml" })];
      db().rpc.related_item_candidates = () => null;
      db().rpc.similar_item_candidates = vi.fn(() => []);
      expect(await live.getRelatedPage(SEED)).toMatchObject({ items: [], total: 0 });
      expect(db().rpc.similar_item_candidates).not.toHaveBeenCalled();
    });

    it("is an empty first page for a hidden or unknown item and for a non-live id", async () => {
      setup();
      db().rpc.related_item_candidates = () => null;
      expect(await live.getRelatedPage(SEED)).toMatchObject({ items: [], page: 1, hasMore: false, total: 0 });
      expect(await live.getRelatedPage("fade-and-beard")).toMatchObject({ items: [], total: 0 });
    });
  });

  describe("item details from public_items", () => {
    const HEAVY = ["highlights", "specs", "includes", "terms"];
    const full = {
      short_description: "Short one",
      brand: "Acme",
      highlights: ["Fast", "Light"],
      specs: [{ label: "Weight", value: "1 kg" }],
      includes: ["Charger"],
      terms: "Warranty 6 months",
      pack_size: "2 pieces"
    };

    it("maps the real detail fields onto the item", async () => {
      db().items = [itemRow(full)];
      db().businesses = [bizRow()];
      const item = await live.getItemDetail("20000000-0000-0000-0000-000000000101");
      expect(item).toMatchObject({ shortDescription: "Short one", brand: "Acme", highlights: ["Fast", "Light"], includes: ["Charger"], terms: "Warranty 6 months", packSize: "2 pieces" });
      expect(item.specs).toEqual([{ label: "Weight", value: "1 kg" }]);
    });

    it("shows the options with their own prices, and the flash discount on every option", async () => {
      const id = "20000000-0000-0000-0000-000000000101";
      const variants = [{ id: "s", label: "Small", price: 500 }, { id: "l", label: "Large", price: 800 }];
      db().items = [itemRow({ variants })];
      db().businesses = [bizRow()];
      const plain = await live.getItemDetail(id);
      expect(plain.variants).toEqual(variants);
      expect(plain.pricing.variants.map((v) => [v.id, v.label, v.regularPrice, v.salePrice])).toEqual([["s", "Small", 500, 500], ["l", "Large", 800, 800]]);
      db().sales = [row(1, { item_id: id, business_id: A })];
      invalidateSnapshot();
      const during = await live.getItemDetail(id);
      expect(during.pricing).toMatchObject({ regularPrice: 1000, salePrice: 800 });
      expect(during.pricing.variants.map((v) => [v.label, v.salePrice, v.discountPercent])).toEqual([["Small", 400, 20], ["Large", 640, 20]]);
    });

    it("an item whose options column holds anything else has none", async () => {
      db().items = [itemRow({ variants: {} })];
      db().businesses = [bizRow()];
      const item = await live.getItemDetail("20000000-0000-0000-0000-000000000101");
      expect(item.variants).toEqual([]);
      expect(item.pricing.variants).toEqual([]);
    });

    it("an item without them gets the defaults, and bad values never throw", async () => {
      db().items = [itemRow()];
      db().businesses = [bizRow()];
      const plain = await live.getItemDetail("20000000-0000-0000-0000-000000000101");
      expect(plain).toMatchObject({ brand: null, highlights: [], includes: [], terms: "", packSize: null, specs: [] });
      db().items = [itemRow({ brand: 1, highlights: "x", specs: 4, includes: {}, terms: [], pack_size: 9, short_description: false })];
      const bad = await live.getItemDetail("20000000-0000-0000-0000-000000000101");
      expect(bad).toMatchObject({ brand: null, highlights: [], includes: [], terms: "", packSize: null, specs: [] });
    });

    describe("options, option variants, option availability and size chart (migration 0086)", () => {
      const ID = "20000000-0000-0000-0000-000000000101";
      const payload = {
        options: [{ key: "size", label: "Size", display: "button", values: [{ id: "s", label: "S" }, { id: "m", label: "M" }] }],
        optionVariants: [{ id: "v1", label: "S", choice: { size: "s" }, price: 1200, salePrice: null, status: "available", sku: null, mediaIds: [], specs: [], unit: null, stockLeft: null }],
        optionAvailability: { axes: ["size"], missing: "unavailable", cells: [{ key: "size=s", choice: { size: "s" }, status: "available", variantId: "v1" }], values: { size: { s: "available", m: "unavailable" } } },
        sizeChart: { id: "c1", name: "Tops", category: null, unit: "cm", columns: ["Size"], rows: [["S"]], overridden: false }
      };
      const setup = (extra = {}) => {
        db().items = [itemRow(extra)];
        db().businesses = [bizRow()];
      };

      it("adds options, optionVariants, optionAvailability and sizeChart, and keeps every existing field as it was", async () => {
        setup();
        const before = await live.getItemDetail(ID);
        db().rpc.public_item_options = () => payload;
        const item = await live.getItemDetail(ID);
        expect(item).toMatchObject(payload);
        const added = ["options", "optionVariants", "optionAvailability", "sizeChart"];
        for (const key of Object.keys(before).filter((k) => !added.includes(k))) expect(item[key], key).toEqual(before[key]);
        expect(db().calls).toContain("public_item_options");
      });

      it("never touches the item's own availability status or its old variants list, which pricing is built from", async () => {
        const legacy = [{ id: "small", label: "Small", price: 900 }, { id: "large", label: "Large", price: 1400 }];
        setup({ availability: "limited_stock", variants: legacy });
        const plain = await live.getItemDetail(ID);
        expect(plain.availability).toBe("limited_stock");
        expect(plain.variants.map((v) => v.id)).toEqual(["small", "large"]);
        expect(plain.pricing.variants.map((v) => v.id)).toEqual(["small", "large"]);
        db().rpc.public_item_options = () => payload;
        const withOptions = await live.getItemDetail(ID);
        expect(typeof withOptions.availability).toBe("string");
        expect(withOptions.availability).toBe("limited_stock");
        expect(withOptions.variants).toEqual(plain.variants);
        expect(withOptions.pricing).toEqual(plain.pricing);
        expect(withOptions.optionAvailability.missing).toBe("unavailable");
      });

      it("an item without options gets empty arrays, an empty matrix and no chart", async () => {
        setup();
        db().rpc.public_item_options = () => ({ options: [], optionVariants: [], optionAvailability: { axes: [], missing: "unavailable", cells: [], values: {} }, sizeChart: null });
        const item = await live.getItemDetail(ID);
        expect(item).toMatchObject({ options: [], optionVariants: [], sizeChart: null, optionAvailability: { axes: [], cells: [], values: {} } });
        expect(item.variants).toEqual([]);
      });

      it("a database without the function yet (not deployed) shows no options instead of failing", async () => {
        setup();
        const item = await live.getItemDetail(ID);
        expect(item).toMatchObject({ options: [], optionVariants: [], sizeChart: null });
        expect(item.optionAvailability).toEqual({ axes: [], missing: "unavailable", cells: [], values: {} });
        expect(typeof item.availability).toBe("string");
      });

      it("any other failure throws, so an item with options is never shown as if it had none", async () => {
        setup();
        db().rpc.public_item_options = () => ({ error: { code: "XX000", message: "boom" } });
        await expect(live.getItemDetail(ID)).rejects.toBeTruthy();
      });

      it("a malformed answer is treated as no options, never spread into the item", async () => {
        setup();
        for (const bad of ["2026-10-01T00:00:00Z", [], null, { options: "x" }, { options: [], optionVariants: "no" }]) {
          db().rpc.public_item_options = () => bad;
          const item = await live.getItemDetail(ID);
          expect(item.options, JSON.stringify(bad)).toEqual([]);
          expect(item).not.toHaveProperty("0");
        }
      });

      it("the demo backend's detail has the same option keys as the live detail, with the same shapes", async () => {
        setup();
        db().rpc.public_item_options = () => payload;
        const liveItem = await live.getItemDetail(ID);
        const { getAllProducts, getItemDetail: demoDetail } = await import("@epicmkt/backend");
        const sandals = (await getAllProducts()).find((p) => p.item?.name === "Women's sandals" || p.name === "Women's sandals");
        const demo = await demoDetail((sandals.item ?? sandals).id);
        for (const key of ["options", "optionVariants", "optionAvailability", "sizeChart"]) {
          expect(liveItem, `live ${key}`).toHaveProperty(key);
          expect(demo, `demo ${key}`).toHaveProperty(key);
        }
        expect(typeof demo.availability).toBe("string");
        expect(Object.keys(demo.optionAvailability).sort()).toEqual(Object.keys(liveItem.optionAvailability).sort());
        expect(Object.keys(demo.optionVariants[0]).sort()).toEqual(Object.keys(liveItem.optionVariants[0]).sort());
        expect(Object.keys(demo.options[0]).sort()).toEqual(Object.keys(liveItem.options[0]).sort());
        expect(Object.keys(demo.sizeChart).sort()).toEqual(Object.keys(liveItem.sizeChart).sort());
      });
    });

    it("store selective and the business page do not ask for the heavy fields", async () => {
      db().items = [itemRow(), itemRow({ id: "20000000-0000-0000-0000-000000000102", name: "Wash", ...full })];
      db().businesses = [bizRow()];
      db().selects = [];
      await live.getStoreSelective("shop-a", { excludeItemId: "20000000-0000-0000-0000-000000000101" });
      await live.getBusiness("shop-a");
      const asked = db().selects.filter(([table]) => table === "public_items");
      expect(asked.length).toBeGreaterThan(0);
      for (const [, columns] of asked) for (const name of HEAVY) expect(columns, name).not.toContain(name);
    });
  });

  describe("the store behind a product page is read once", () => {
    it("shares one request between callers that ask together, by slug or by id", async () => {
      vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 60_000 }); // past any answer an earlier test left in the short-lived store cache
      db().businesses = [bizRow()];
      db().calls = [];
      const [a, b] = await Promise.all([live.getBusinessLite("shop-a"), live.getBusinessLite("shop-a")]);
      expect(a.slug).toBe("shop-a");
      expect(b.id).toBe(a.id);
      await live.getBusinessLite(a.id);
      vi.useRealTimers();
      expect(db().calls.filter((c) => c === "public_businesses")).toHaveLength(1);
    });
    it("does not keep a failed read", async () => {
      db().businesses = [];
      await expect(live.getBusinessLite("shop-zzz")).rejects.toMatchObject({ name: "NotFoundError" });
    });
  });
});

describe("home products", () => {
  const SHOP = "10000000-0000-0000-0000-000000000001";
  const row = (n, over = {}) => ({
    id: `item-${n}`,
    business_id: SHOP,
    name: `Product ${n}`,
    price: "100",
    price_type: "fixed",
    availability: "available",
    image_paths: [],
    video_paths: [],
    created_at: `2026-02-0${n}T00:00:00Z`,
    ...over
  });

  it("lists public products newest first with their store, at regular price when nothing is on sale", async () => {
    const db = fake.current.state;
    db.businesses = [{ id: SHOP, slug: "shop-a", name: "Shop A", plan_key: "standard", verification_level: "unverified" }];
    db.items = [row(1, { image_paths: ["a/1.webp"] }), row(2), row(3, { business_id: "99999999-0000-0000-0000-000000000009" })];
    db.sales = [];
    const items = await live.getAllProducts();
    expect(items.map((r) => r.name).sort()).toEqual(["Product 1", "Product 2"]);
    const first = items.find((r) => r.name === "Product 1");
    expect(first.business).toMatchObject({ id: SHOP, slug: "shop-a", name: "Shop A", verified: false, featured: false });
    expect(first.pricing).toMatchObject({ regularPrice: 100, salePrice: 100, savings: 0 });
    expect(first.flash).toBeNull();
  });

  describe("size values (migration 0110)", () => {
    const shop = () => { fake.current.state.businesses = [{ id: SHOP, slug: "shop-a", name: "Shop A", plan_key: "standard", verification_level: "unverified" }]; };
    const shoe = (system, value) => ({ scale: "shoe", system, value });

    it("puts each item's stored size values on the product, from one call", async () => {
      const db = fake.current.state;
      shop();
      db.items = [row(1), row(2)];
      const calls = [];
      db.rpc = { public_item_size_values: (args) => (calls.push(args), { "item-1": [shoe("eu", 42), shoe("eu", 43)] }) };
      const items = await live.getAllProducts();
      expect(items.find((p) => p.id === "item-1").sizeValues).toEqual([shoe("eu", 42), shoe("eu", 43)]);
      expect("sizeValues" in items.find((p) => p.id === "item-2")).toBe(false);
      expect(calls).toHaveLength(1);
    });

    it("lists products without sizes when the function is missing, fails, or answers the wrong shape", async () => {
      for (const handler of [undefined, () => ({ error: { code: "42883", message: "function does not exist" } }), () => { throw new Error("network"); }, () => [1, 2]]) {
        const db = fake.current.state;
        shop();
        db.items = [row(1), row(2)];
        db.rpc = handler ? { public_item_size_values: handler } : {};
        const items = await live.getAllProducts();
        expect(items.map((p) => p.id).sort()).toEqual(["item-1", "item-2"]);
        expect(items.every((p) => !("sizeValues" in p))).toBe(true);
      }
    });
  });

  it("flags verified and featured stores", async () => {
    const db = fake.current.state;
    db.businesses = [{ id: SHOP, slug: "shop-a", name: "Shop A", plan_key: "premium", verification_level: "verified" }];
    db.items = [row(1)];
    const items = await live.getAllProducts();
    expect(items[0].business).toMatchObject({ verified: true, featured: true });
  });

  it("returns every product once", async () => {
    const db = fake.current.state;
    db.businesses = [{ id: SHOP, slug: "shop-a", name: "Shop A", plan_key: "standard", verification_level: "unverified" }];
    db.items = [1, 2, 3, 4, 5].map((n) => row(n));
    const ids = (await live.getAllProducts()).map((r) => r.id);
    expect(ids).toHaveLength(5);
    expect(new Set(ids).size).toBe(5);
  });

  it("puts a running flash sale's price on the product", async () => {
    const db = fake.current.state;
    const itemId = "20000000-0000-0000-0000-000000000001";
    db.businesses = [{ id: SHOP, slug: "shop-a", name: "Shop A", plan_key: "standard", verification_level: "unverified" }];
    db.items = [row(1, { id: itemId, price: "1000", name: "Fade" })];
    db.sales = [saleRow({ business_id: SHOP, item_id: itemId })];
    const items = await live.getAllProducts();
    expect(items[0].pricing).toMatchObject({ regularPrice: 1000, salePrice: 800 });
    expect(items[0].flash).not.toBeNull();
  });
});

describe("a shop's flash sales", () => {
  it("asks only for that shop, not every live sale", async () => {
    const now = Date.now();
    db().sales = [
      row(1, { business_id: B, now, ends_at: new Date(now + HOUR).toISOString() }),
      row(2, { business_id: A, now, ends_at: new Date(now + 5 * HOUR).toISOString() })
    ];
    const result = await live.list({ businessId: A });
    expect(result.items.map((e) => e.item.name)).toEqual(["Item 2"]);
    expect(result.total).toBe(1);
  });
});
