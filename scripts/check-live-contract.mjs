// Asks the LIVE Supabase project whether it has every column of every public view the app reads (supabase/live-contract.json).
// Reads only, with the public anon key (the same access any visitor has). Exit 1 and a plain list of what is missing when the
// database is behind the code. Needs SUPABASE_URL and SUPABASE_ANON_KEY (both public values). `--site <url>` also checks the home page.
import { readFileSync } from "node:fs";

const url = (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
const key = process.env.SUPABASE_ANON_KEY ?? "";
const siteIdx = process.argv.indexOf("--site");
const site = siteIdx > 0 ? process.argv[siteIdx + 1] : process.env.SITE_URL;
if (!url || !key) {
  console.log("Skipped: set SUPABASE_URL and SUPABASE_ANON_KEY to check the live database.");
  process.exit(0);
}
const { views } = JSON.parse(readFileSync(new URL("../supabase/live-contract.json", import.meta.url), "utf8"));
const headers = { apikey: key, Authorization: `Bearer ${key}` };
const problems = [];

async function check(view, cols) {
  const res = await fetch(`${url}/rest/v1/${view}?select=${cols.join(",")}&limit=1`, { headers, signal: AbortSignal.timeout(15000) });
  if (res.ok) return;
  const body = await res.text();
  if (res.status === 400 || res.status === 404) {
    // Name exactly which columns are missing, one at a time.
    const missing = [];
    for (const col of cols) {
      const r = await fetch(`${url}/rest/v1/${view}?select=${col}&limit=1`, { headers, signal: AbortSignal.timeout(15000) });
      if (!r.ok) missing.push(col);
    }
    problems.push(`${view}: ${missing.length ? "missing column(s) " + missing.join(", ") : "refused (" + res.status + ") " + body.slice(0, 160)}`);
  } else problems.push(`${view}: HTTP ${res.status}`);
}

for (const [view, cols] of Object.entries(views)) {
  try {
    await check(view, cols);
  } catch (e) {
    problems.push(`${view}: ${e.message}`);
  }
}
if (site) {
  try {
    const r = await fetch(site, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) problems.push(`site ${site}: HTTP ${r.status}`);
    else if (!(await r.text()).includes('id="root"')) problems.push(`site ${site}: the page has no app root`);
  } catch (e) {
    problems.push(`site ${site}: ${e.message}`);
  }
}
if (problems.length) {
  console.error("The live project is NOT ready for this code:\n - " + problems.join("\n - ") + "\nRun the missing migrations (Actions → Deploy Supabase, or supabase/catch-up/) before releasing.");
  process.exit(1);
}
console.log(`OK: ${Object.keys(views).length} views have every column the app reads${site ? "; the site answers" : ""}.`);
