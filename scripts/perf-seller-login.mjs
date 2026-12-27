// Loads the seller portal's login page as a signed-out visitor on a simulated phone, and checks the numbers against budgets.
//
//   VITE_SUPABASE_URL=https://x.supabase.co VITE_SUPABASE_ANON_KEY=x npm run build -w seller
//   node scripts/perf-seller-login.mjs [--dist seller/dist] [--check]
//
// The build is served here with seller/vercel.json's rewrite, gzipped. Supabase answers 401 after 1.2 s and /api/rate takes
// 2.1 s, as measured on the live site. These are lab numbers: compare them with each other, not with Lighthouse.
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";

export const BUDGETS = { lcpMs: 3500, tbtMs: 200, jsKiB: 170, unusedCssKiB: 45, offOriginRequests: 0, cspViolations: 0 };
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" };
const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const dist = resolve(args.includes("--dist") ? args[args.indexOf("--dist") + 1] : join(root, "seller/dist"));
const { rewrites, headers: headerRules } = JSON.parse(readFileSync(join(root, "seller/vercel.json"), "utf8"));
const headersFor = (path) => Object.fromEntries(headerRules.filter((r) => new RegExp(`^${r.source}$`).test(path)).flatMap((r) => r.headers.map((h) => [h.key, h.value])));

const server = createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (path === "/api/rate") return void setTimeout(() => res.writeHead(200, { "Content-Type": TYPES[".json"] }).end('{"kesPerUsd":129}'), 2100);
  let file = join(dist, path);
  if (!file.startsWith(dist) || !existsSync(file) || !statSync(file).isFile()) {
    const hit = rewrites.find((r) => new RegExp(`^${r.source}$`).test(path));
    if (!hit) return void res.writeHead(404).end("Not found");
    file = join(dist, hit.destination);
  }
  const ext = file.slice(file.lastIndexOf("."));
  const headers = { ...headersFor(path), "Content-Type": TYPES[ext] ?? "application/octet-stream" };
  if ([".js", ".css", ".html", ".svg"].includes(ext)) return void res.writeHead(200, { ...headers, "Content-Encoding": "gzip" }).end(gzipSync(readFileSync(file)));
  res.writeHead(200, headers);
  createReadStream(file).pipe(res);
});

async function visit(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const offOrigin = [];
  const consoleErrors = [];
  let rateCalls = 0;
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  page.on("request", (r) => {
    if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) offOrigin.push(r.url());
    if (r.url().endsWith("/api/rate")) rateCalls += 1;
  });
  await page.route((url) => !url.href.startsWith(origin), async (route) => {
    await new Promise((r) => setTimeout(r, 1200));
    await route.fulfill({ status: 401, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: '{"message":"JWT required"}' });
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.addInitScript(() => {
    window.__perf = { lcp: 0, tbt: 0, csp: 0 };
    document.addEventListener("securitypolicyviolation", () => { window.__perf.csp += 1; });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.tbt += Math.max(0, e.duration - 50); }).observe({ type: "longtask", buffered: true });
  });
  await page.coverage.startCSSCoverage();
  await page.goto(`${origin}/`, { waitUntil: "load" });
  await page.getByRole("heading", { name: "Seller sign in" }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(3500);
  const coverage = await page.coverage.stopCSSCoverage();
  const unusedCss = coverage.reduce((n, c) => n + (c.text?.length ?? 0) - c.ranges.reduce((m, r) => m + r.end - r.start, 0), 0);
  const out = await page.evaluate(() => {
    const js = performance.getEntriesByType("resource").filter((r) => r.name.endsWith(".js"));
    return { cspViolations: window.__perf.csp, lcpMs: window.__perf.lcp, tbtMs: window.__perf.tbt, jsKiB: js.reduce((n, r) => n + r.encodedBodySize, 0) / 1024 };
  });
  await context.close();
  return { ...out, unusedCssKiB: unusedCss / 1024, offOriginRequests: offOrigin.length, rateCalls, consoleErrors: consoleErrors.length };
}

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const runs = [];
try {
  for (let i = 0; i < 3; i += 1) runs.push(await visit(browser, origin));
} finally {
  await browser.close();
  server.close();
}
const median = Object.fromEntries(Object.keys(runs[0]).map((k) => [k, Math.round(runs.map((r) => r[k]).sort((a, b) => a - b)[1])]));
console.log(JSON.stringify(median, null, 2));
const over = Object.entries(BUDGETS).filter(([k, max]) => median[k] > max);
for (const [k, max] of over) console.log(`over budget: ${k} is ${median[k]}, the limit is ${max}`);
if (args.includes("--check") && over.length) process.exit(1);
