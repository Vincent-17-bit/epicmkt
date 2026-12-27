// Loads shopper pages on a simulated phone and a desktop and writes perf-report.md (medians of 3 runs).
//
//   node scripts/perf/request-count.mjs                      local: builds the client against mock-supabase.mjs
//   SITE_URL=https://... node scripts/perf/request-count.mjs  also loads a live site, read-only
//
// Needs Chromium (npx playwright install chromium, or CHROMIUM_PATH). Options: --runs 3, --out perf-report.md, --skip-build.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import { startMockSupabase } from "./mock-supabase.mjs";
import { median, serialCount, serialHops } from "./metrics.mjs";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const RUNS = Number(arg("--runs", 3));
const OUT = resolve(root, arg("--out", "perf-report.md"));
const DIST = join(root, ".perf/dist");
const DB_PORT = 54399;
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json" };

const db = await startMockSupabase({ port: DB_PORT });
const env = { VITE_SUPABASE_URL: db.url, VITE_SUPABASE_ANON_KEY: "local", SUPABASE_URL: db.url, SUPABASE_ANON_KEY: "local" };
Object.assign(process.env, env);
// The /api functions run in this process. Anything they ask of the internet (the exchange rate) fails at once, so a run is
// repeatable and does not wait on someone else's server; they fall back the way they do in an outage.
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const { hostname } = new URL(input?.url ?? input);
  if (hostname === "127.0.0.1") return realFetch(input, init);
  if (hostname === "open.er-api.com") return Promise.resolve(Response.json({ result: "success", rates: { KES: 129 } }));
  return Promise.reject(new TypeError("offline"));
};

if (!process.argv.includes("--skip-build")) {
  // Not spawnSync: the build does not call the database, but a blocked event loop would stall anything that did.
  const built = spawnSync("npx", ["vite", "build", "--outDir", DIST, "--emptyOutDir", "--logLevel", "error"], { cwd: join(root, "client"), env: process.env, stdio: "inherit", shell: process.platform === "win32" });
  if (built.status !== 0) process.exit(1);
}

// The app, plus its /api edge functions run here as they are.
const app = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const api = url.pathname.match(/^\/api\/([\w-]+)$/);
  const send = (status, headers, body) => {
    const zip = /json|javascript|css|html|svg/.test(headers["content-type"] ?? "") && body.length > 200;
    res.writeHead(status, zip ? { ...headers, "content-encoding": "gzip" } : headers);
    res.end(zip ? gzipSync(body) : body);
  };
  if (api) {
    const file = join(root, "client/api", `${api[1]}.js`);
    if (!existsSync(file)) return send(404, { "content-type": "text/plain" }, Buffer.from("Not found"));
    try {
      const { default: handler } = await import(pathToFileURL(file).href);
      const out = await handler(new Request(url, { method: req.method, headers: { accept: req.headers.accept ?? "*/*" } }));
      return send(out.status, Object.fromEntries(out.headers), Buffer.from(await out.arrayBuffer()));
    } catch (error) {
      return send(500, { "content-type": "text/plain" }, Buffer.from(String(error?.message ?? error)));
    }
  }
  let file = join(DIST, url.pathname);
  if (!file.startsWith(DIST) || !existsSync(file) || !statSync(file).isFile()) file = join(DIST, "index.html");
  send(200, { "content-type": TYPES[file.slice(file.lastIndexOf("."))] ?? "application/octet-stream" }, readFileSync(file));
});
await new Promise((done) => app.listen(0, "127.0.0.1", done));
const local = `http://127.0.0.1:${app.address().port}`;

const shop = db.tables.public_businesses[0];
const item = db.tables.public_items[0];
const PAGES = [
  ["Home", "/"],
  ["Category", `/c/${shop.category_id}`],
  ["Search", "/search?q=bread"],
  ["Business", `/b/${shop.slug}`],
  ["Product (scrolled)", `/b/${shop.slug}/i/${item.id}`],
  ["Flash sales", "/flash"],
  ["Offers", "/offers"]
];
const PROFILES = {
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, cpu: 4, network: { latency: 400, downloadThroughput: 400e3 / 8, uploadThroughput: 400e3 / 8 } },
  desktop: { viewport: { width: 1366, height: 768 }, cpu: 1, network: null }
};
const isData = (url) => /\/rest\/v1\/|\/api\//.test(new URL(url).pathname);

async function load(browser, address, { cpu, network, ...viewport }, scroll) {
  const context = await browser.newContext({ ...viewport, serviceWorkers: "block" });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: false });
  if (network) await cdp.send("Network.emulateNetworkConditions", { offline: false, ...network });
  if (cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  const seen = new Map();
  let last = Date.now();
  cdp.on("Network.requestWillBeSent", (e) => {
    if (e.request.url.startsWith("data:") || e.request.method === "OPTIONS") return;
    seen.set(e.requestId, { url: e.request.url, start: e.timestamp, end: null, bytes: 0 });
    last = Date.now();
  });
  const finish = (e) => {
    const r = seen.get(e.requestId);
    if (r) Object.assign(r, { end: e.timestamp, bytes: e.encodedDataLength ?? 0 });
    last = Date.now();
  };
  // A body the page never reads (an error answer, say) reports no "finished": the answer arriving counts as the end.
  cdp.on("Network.responseReceived", (e) => {
    const r = seen.get(e.requestId);
    if (r && r.end === null) Object.assign(r, { end: e.timestamp, bytes: e.response.encodedDataLength ?? 0 });
    last = Date.now();
  });
  cdp.on("Network.loadingFinished", finish);
  cdp.on("Network.loadingFailed", finish);
  // Settled: nothing in flight and nothing new for 3 s.
  const settle = async () => {
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline && ([...seen.values()].some((r) => r.end === null) || Date.now() - last < 3000)) await page.waitForTimeout(200);
  };
  await page.goto(address, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await settle();
  if (scroll) {
    for (let i = 0; i < 40; i += 1) {
      await page.mouse.wheel(0, 700);
      await page.waitForTimeout(150);
    }
    await settle();
  }
  const fcp = await page.evaluate(() => performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0);
  if (process.env.PERF_DEBUG) console.log(address, "unfinished:", [...seen.values()].filter((r) => r.end === null).map((r) => r.url), "count", seen.size);
  await context.close();
  const requests = [...seen.values()].filter((r) => r.end !== null);
  const data = requests.filter((r) => isData(r.url));
  const zero = Math.min(...requests.map((r) => r.start));
  return {
    requests: requests.length,
    dataRequests: data.length,
    kib: requests.reduce((n, r) => n + r.bytes, 0) / 1024,
    serial: data.length ? serialCount(data) : 0,
    hops: serialHops(data),
    fcpMs: fcp,
    settledMs: (Math.max(...requests.map((r) => r.end)) - zero) * 1000,
    names: data.map((r) => new URL(r.url).pathname.replace("/rest/v1/", ""))
  };
}

// A local run talks to this machine only: sign-in widgets, map tiles and the like fail at once instead of adding noise and waiting.
const offline = process.env.SITE_URL ? [] : ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "--no-proxy-server"];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: offline });
const sites = [["local mock", local, PAGES]];
// A live site is only read. Its shop and product addresses are not known here, so only the fixed pages are loaded.
if (process.env.SITE_URL) sites.push(["live site", process.env.SITE_URL.replace(/\/+$/, ""), PAGES.filter(([name]) => !/Business|Product|Category/.test(name))]);

const lines = ["# Performance report", "", `Medians of ${RUNS} runs, cold cache, service worker off. "Data" is Supabase and /api requests; "serial" counts data requests that started after another had finished; "hops" is the longest such chain. Local numbers use made-up data (scripts/perf/mock-supabase.mjs) and are for comparing before with after, not for quoting as live speed.`];
let listing = [];
try {
  for (const [label, origin, pages] of sites) {
    for (const [profile, settings] of Object.entries(PROFILES)) {
      lines.push("", `## ${label}, ${profile}`, "", "| Page | Requests | Data | Serial | Hops | KiB | First content (ms) | Settled (ms) |", "|---|---|---|---|---|---|---|---|");
      for (const [name, path] of pages) {
        const runs = [];
        for (let i = 0; i < RUNS; i += 1) runs.push(await load(browser, origin + path, settings, name.startsWith("Product")));
        const m = (key) => Math.round(median(runs.map((r) => r[key])));
        lines.push(`| ${name} | ${m("requests")} | ${m("dataRequests")} | ${m("serial")} | ${m("hops")} | ${m("kib")} | ${m("fcpMs")} | ${m("settledMs")} |`);
        console.log(lines.at(-1));
        if (label === "local mock" && profile === "mobile") listing.push(`- **${name}:** ${runs[0].names.join(", ")}`);
      }
    }
  }
} finally {
  await browser.close();
  app.close();
  db.close();
}
lines.push("", "## Data requests per page (local, mobile, first run)", "", ...listing, "");
writeFileSync(OUT, lines.join("\n"));
console.log(`wrote ${OUT}`);
process.exit(0);
