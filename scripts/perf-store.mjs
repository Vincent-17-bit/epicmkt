// Speed check for a store page, run from your own computer (it needs to reach the site):
//   node scripts/perf-store.mjs https://epicmkt-client.vercel.app/b/<store-slug>
// It opens the page like a phone (3 times by default; pass a number after the URL to change that), waits for it to settle, then watches 5 seconds of "doing nothing" and reports how much
// time the browser spent on layout and on style recalculation. Targets: layout under 10 ms, style under 100 ms.
import { chromium } from "playwright";

const url = process.argv[2];
const RUNS = Number(process.argv[3] ?? 3);
if (!url) {
  console.error("Usage: node scripts/perf-store.mjs <store page url>");
  process.exit(2);
}
const LAYOUT_MS = 10;
const STYLE_MS = 100;

const browser = await chromium.launch();
const rows = [];
for (let run = 1; run <= RUNS; run += 1) {
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send("Performance.enable");
let requests = 0;
let bytes = 0;
page.on("response", async (res) => {
  requests += 1;
  bytes += Number((await res.allHeaders().catch(() => ({})))["content-length"] ?? 0);
});
const started = Date.now();
await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
const domReady = Date.now() - started;
const loaded = await page.waitForLoadState("load", { timeout: 60000 }).then(() => Date.now() - started, () => null);
await page.waitForLoadState("networkidle", { timeout: 40000 }).catch(() => {}); // on a slow connection images are still arriving, which is loading work, not idle work
await page.waitForTimeout(6000);
const read = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
const a = await read();
await page.waitForTimeout(5000);
const b = await read();
const ms = (name) => Math.round((b[name] - a[name]) * 1000);
const layout = ms("LayoutDuration");
const style = ms("RecalcStyleDuration");
rows.push({ domReady, loaded, requests, mb: Math.round(bytes / 1e5) / 10, layout, style, layouts: b.LayoutCount - a.LayoutCount, recalcs: b.RecalcStyleCount - a.RecalcStyleCount, nodes: b.Nodes });
await context.close();
}
const mid = (key) => rows.map((r) => r[key]).sort((x, y) => x - y)[Math.floor(rows.length / 2)];
const layout = mid("layout");
const style = mid("style");
rows.forEach((r, i) => console.log(`run ${i + 1}: page ready ${r.domReady} ms, fully loaded ${r.loaded ?? "over 60000"} ms, ${r.requests} requests, about ${r.mb} MB; layout ${r.layout} ms, style ${r.style} ms, layouts ${r.layouts}, recalcs ${r.recalcs}, nodes ${r.nodes}`));
console.log(`Layout time while idle:        ${layout} ms  (target < ${LAYOUT_MS})  ${layout < LAYOUT_MS ? "PASS" : "FAIL"}`);
console.log(`Style recalculation while idle: ${style} ms  (target < ${STYLE_MS})  ${style < STYLE_MS ? "PASS" : "FAIL"}`);
console.log(`Middle result of ${RUNS} runs. DOM nodes: ${mid("nodes")}`);
await browser.close();
process.exit(layout < LAYOUT_MS && style < STYLE_MS ? 0 : 1);
