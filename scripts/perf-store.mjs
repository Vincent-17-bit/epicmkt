// Speed check for a store page, run from your own computer (it needs to reach the site):
//   node scripts/perf-store.mjs https://epicmkt-client.vercel.app/b/<store-slug>
// It opens the page like a phone, waits for it to settle, then watches 5 seconds of "doing nothing" and reports how much
// time the browser spent on layout and on style recalculation. Targets: layout under 10 ms, style under 100 ms.
import { chromium } from "playwright";

const url = process.argv[2];
if (!url) {
  console.error("Usage: node scripts/perf-store.mjs <store page url>");
  process.exit(2);
}
const LAYOUT_MS = 10;
const STYLE_MS = 100;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send("Performance.enable");
await page.goto(url, { waitUntil: "load" });
await page.waitForTimeout(6000);
const read = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
const a = await read();
await page.waitForTimeout(5000);
const b = await read();
const ms = (name) => Math.round((b[name] - a[name]) * 1000);
const layout = ms("LayoutDuration");
const style = ms("RecalcStyleDuration");
console.log(`Layout time while idle:        ${layout} ms  (target < ${LAYOUT_MS})  ${layout < LAYOUT_MS ? "PASS" : "FAIL"}`);
console.log(`Style recalculation while idle: ${style} ms  (target < ${STYLE_MS})  ${style < STYLE_MS ? "PASS" : "FAIL"}`);
console.log(`Layouts: ${b.LayoutCount - a.LayoutCount}, style recalcs: ${b.RecalcStyleCount - a.RecalcStyleCount}, DOM nodes: ${b.Nodes}`);
await browser.close();
process.exit(layout < LAYOUT_MS && style < STYLE_MS ? 0 : 1);
