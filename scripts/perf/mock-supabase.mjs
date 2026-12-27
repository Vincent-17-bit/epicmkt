// A small local stand-in for Supabase's REST API, holding made-up data, so page loads can be counted over real HTTP.
// The app's built-in demo backend runs inside the browser and makes no requests, so it cannot be used for this.
// Columns come from supabase/live-contract.json. Unknown functions answer 404 PGRST202, like a database that lacks them.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { gzipSync } from "node:zlib";
import { categories } from "../../client/src/data/categories.js";

const root = new URL("../../", import.meta.url);
const contract = JSON.parse(readFileSync(new URL("supabase/live-contract.json", root), "utf8")).views;
const picture = readFileSync(new URL("client/public/icon-192.png", root));
const COUNTS = { businesses: 80, itemsEach: 20, flash: 60 };

const uuid = (kind, n) => `${String(kind).padStart(8, "0")}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const blank = (view) => Object.fromEntries(contract[view].map((column) => [column, null]));
const day = 86_400_000;
const NOUNS = ["Bread", "White bread", "Brown bread", "Bun", "Cake", "Milk", "Butter", "Jam", "Tea", "Sugar", "Flour", "Juice"];
const SECTIONS = ["Bakery", "Dairy", "Pantry"];

export function fixtures(now = Date.now()) {
  const businesses = Array.from({ length: COUNTS.businesses }, (_, b) => ({
    ...blank("public_businesses"),
    id: uuid(1, b), slug: `shop-${b}`, name: `Sample Shop ${b}`, category_id: categories[b % 4].id,
    plan_key: b % 5 === 0 ? "premium" : "basic", verification_level: "none", tagline: "Fresh every morning",
    description: "A made-up shop used only to measure page loads. ".repeat(4), phone: "+254700000000", whatsapp: "+254700000000",
    socials: {}, amenities: [], payment_methods: ["M-Pesa"], county: "Kisumu", town: "Maseno", address: "Main Street",
    lat: -0.004 + b / 5000, lng: 34.6 + b / 5000, tags: [], hours: {}, exceptions: [], created_at: new Date(now - b * day).toISOString(),
    product_count: COUNTS.itemsEach, timezone: "Africa/Nairobi", shop_settings: {}, country: "KE", currency: "KES"
  }));
  const items = businesses.flatMap((shop, b) => Array.from({ length: COUNTS.itemsEach }, (_, i) => ({
    ...blank("public_items"),
    id: uuid(2, b * 100 + i), business_id: shop.id, name: `${NOUNS[i % NOUNS.length]} ${b}-${i}`,
    description: "Made-up item description with enough words to weigh about what a real one does. ".repeat(3),
    section: SECTIONS[i % SECTIONS.length], price: 50 + ((b + i) % 40) * 10, price_type: "fixed", availability: "available", sort: i,
    created_at: new Date(now - (b * 100 + i) * 60_000).toISOString(), image_paths: [`sample/${b}-${i}.png`], video_paths: [],
    highlights: ["Baked today", "No preservatives"], specs: Array.from({ length: 8 }, (_, s) => ({ label: `Detail ${s}`, value: "Value" })),
    includes: [], terms: "Sample terms. ".repeat(10), media: [], variants: [], has_options: false, has_3d: false, option_count: 0,
    notices: [], gallery: [], works_with: [], blocked_countries: [], local_only: false
  })));
  const flash = Array.from({ length: COUNTS.flash }, (_, f) => {
    const item = items[f * 21];
    const shop = businesses.find((s) => s.id === item.business_id);
    return {
      ...blank("public_flash_sales"),
      id: uuid(3, f), business_id: shop.id, item_id: item.id, headline: "Today only", starts_at: new Date(now - day).toISOString(),
      ends_at: new Date(now + day + f * 60_000).toISOString(), discount_type: "percent", discount_value: 10, variant_overrides: null,
      item_name: item.name, item_description: item.description, item_section: item.section, item_price_type: "fixed",
      item_availability: "available", item_image_path: item.image_paths[0], regular_price: item.price, sale_price: Math.round(item.price * 0.9),
      savings: Math.round(item.price * 0.1), discount_percent: 10, business_slug: shop.slug, business_name: shop.name,
      business_category_id: shop.category_id, business_town: shop.town, business_county: shop.county, business_lat: shop.lat,
      business_lng: shop.lng, business_phone: shop.phone, business_whatsapp: shop.whatsapp, business_verification_level: "none",
      business_hours: {}, business_exceptions: [], business_timezone: "Africa/Nairobi", server_now: new Date(now).toISOString(), remaining_ms: day
    };
  });
  return {
    public_businesses: businesses,
    public_items: items,
    public_flash_sales: flash,
    categories: categories.map((c, i) => ({ id: c.id, name: c.name, icon: c.icon ?? null, sort: i, active: true }))
  };
}

const unquote = (v) => v.replace(/^"|"$/g, "");
const matches = (value, spec) => {
  const [op, ...rest] = spec.split(".");
  const arg = rest.join(".");
  if (op === "eq") return String(value) === arg;
  if (op === "neq") return String(value) !== arg;
  if (op === "in") return arg.slice(1, -1).split(",").map(unquote).includes(String(value));
  if (op === "gt") return value > arg;
  if (op === "gte") return value >= arg;
  if (op === "lt") return value < arg;
  if (op === "lte") return value <= arg;
  if (op === "is") return arg === "null" ? value === null : String(value) === arg;
  if (op === "ilike") return new RegExp(`^${arg.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/[*%]/g, ".*")}$`, "i").test(value ?? "");
  return true;
};

function select(rows, params) {
  let out = rows;
  for (const [key, spec] of params) {
    if (["select", "order", "limit", "offset", "or", "and"].includes(key)) continue;
    out = out.filter((row) => matches(row[key], spec));
  }
  const or = params.get("or");
  if (or) {
    const parts = or.slice(1, -1).split(",").map((p) => p.split("."));
    if (parts.every((p) => p[1] === "ilike")) out = out.filter((row) => parts.some(([k, ...spec]) => matches(row[k], spec.join("."))));
  }
  for (const part of (params.get("order") ?? "").split(",").filter(Boolean).reverse()) {
    const [key, dir] = part.split(".");
    const sign = dir === "desc" ? -1 : 1;
    out = [...out].sort((a, b) => (a[key] > b[key] ? sign : a[key] < b[key] ? -sign : 0));
  }
  const offset = Number(params.get("offset") ?? 0);
  out = out.slice(offset, offset + Number(params.get("limit") ?? 1000));
  const columns = params.get("select");
  if (!columns || columns === "*") return out;
  const names = columns.split(",").map((c) => c.trim().split(":")[0]);
  return out.map((row) => Object.fromEntries(names.map((n) => [n, row[n] ?? null])));
}

export function startMockSupabase({ port = 0 } = {}) {
  const tables = fixtures();
  const rpcs = {
    get_server_time: () => new Date().toISOString(),
    similar_item_candidates: () => tables.public_items.filter((r) => /bread|bun/i.test(r.name)).slice(0, 120),
    related_item_candidates: (args) => ({ item: { id: args.p_item_id }, candidates: [], relations: [] })
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,HEAD,OPTIONS", "access-control-expose-headers": "content-range", "timing-allow-origin": "*" };
    const send = (status, body, type = "application/json") => {
      const data = type === "application/json" ? gzipSync(JSON.stringify(body)) : body;
      res.writeHead(status, { ...cors, "content-type": type, ...(type === "application/json" ? { "content-encoding": "gzip" } : {}) });
      res.end(data);
    };
    if (req.method === "OPTIONS") return void res.writeHead(204, cors).end();
    if (url.pathname.startsWith("/storage/")) return send(200, picture, "image/png");
    const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/);
    if (rpc) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const args = chunks.length ? JSON.parse(Buffer.concat(chunks).toString() || "{}") : Object.fromEntries(url.searchParams);
      return rpcs[rpc[1]] ? send(200, rpcs[rpc[1]](args)) : send(404, { code: "PGRST202", message: "function not found" });
    }
    const table = url.pathname.match(/^\/rest\/v1\/(\w+)$/);
    if (table) {
      const rows = select(tables[table[1]] ?? [], url.searchParams);
      return (req.headers.accept ?? "").includes("vnd.pgrst.object") ? send(rows.length ? 200 : 406, rows[0] ?? { code: "PGRST116" }) : send(200, rows);
    }
    // Writes (analytics) and anything else: accepted, nothing stored.
    send(200, {});
  });
  return new Promise((done) => server.listen(port, "127.0.0.1", () => done({ url: `http://127.0.0.1:${server.address().port}`, tables, close: () => server.close() })));
}
