// Run after "npm run build". Fails when one of the problems PageSpeed reported comes back.
// Budgets are compressed sizes of what a visitor downloads before the sign-in page can show.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const BUDGET_KB = { js: 175, css: 10 };
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");
const problems = [];
const check = (ok, message) => ok || problems.push(message);

const html = read("dist/index.html");
check(/<meta name="description" content="[^"]{30,}"/.test(html), "index.html has no meta description");

check(/<meta name="robots" content="noindex/.test(html), "index.html no longer asks search engines to stay out");

const size = (path) => gzipSync(readFileSync(resolve(root, "dist", path.slice(1)))).length / 1024;
const first = {
  js: [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]),
};
// The sign-in stylesheet is written into the page (vite.head.js), so measure that block.
const inlineCss = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("");
const measured = {
  js: first.js.reduce((sum, file) => sum + size(file), 0),
  css: gzipSync(inlineCss).length / 1024,
};
check(!/rel="stylesheet"/.test(html), "a stylesheet blocks the first paint again");
for (const [kind, total] of Object.entries(measured)) {
  console.log(`first download ${kind}: ${total.toFixed(1)} KB (budget ${BUDGET_KB[kind]} KB)`);
  check(total > 0 && total <= BUDGET_KB[kind], `first-download ${kind} is ${total.toFixed(1)} KB, over ${BUDGET_KB[kind]} KB. Load the new code with lazy() or from shell.css`);
}

check(existsSync(resolve(root, "dist/robots.txt")) && /^User-agent: \*/m.test(read("dist/robots.txt")), "robots.txt is missing or invalid");

const config = JSON.parse(read("vercel.json"));
for (const path of ["/robots.txt", "/llms.txt", "/.well-known/ard.json", "/assets/old-file.js"]) {
  check(!config.rewrites.some((r) => new RegExp(`^${r.source}$`).test(path)), `vercel.json answers ${path} with the app page instead of the file or a 404`);
}
for (const path of ["/", "/admin", "/admin/businesses/123"]) {
  check(config.rewrites.some((r) => new RegExp(`^${r.source}$`).test(path)), `vercel.json no longer serves the app at ${path}`);
}
const headers = config.headers.flatMap((h) => h.headers.map((x) => x.key));
const robots = config.headers.flatMap((h) => h.headers).find((h) => h.key === "X-Robots-Tag")?.value ?? "";
check(/noindex/.test(robots), "vercel.json no longer sends X-Robots-Tag: noindex");
for (const key of ["Content-Security-Policy", "Cross-Origin-Opener-Policy", "X-Frame-Options", "X-Content-Type-Options", "Cache-Control"]) {
  check(headers.includes(key), `vercel.json lost the ${key} header`);
}

// The security policy must allow the database this build talks to, or nobody can sign in.
const database = process.env.VITE_SUPABASE_URL;
if (database?.startsWith("https://")) {
  const csp = config.headers.flatMap((h) => h.headers).find((h) => h.key === "Content-Security-Policy")?.value ?? "";
  const sources = /connect-src ([^;]+)/.exec(csp)?.[1].split(" ") ?? [];
  const { hostname, origin } = new URL(database);
  const allowed = sources.some((s) => s === origin || (s.startsWith("https://*.") && hostname.endsWith(s.slice("https://*".length))));
  check(allowed, `vercel.json's Content-Security-Policy blocks ${origin}. Add it (https and wss) to connect-src`);
}

if (problems.length) {
  console.error(problems.map((p) => `FAIL: ${p}`).join("\n"));
  process.exit(1);
}
console.log("site checks passed");
