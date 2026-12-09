import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const read = (name) => JSON.parse(readFileSync(join(here, name), "utf8"));
const NOW = Date.parse("2026-12-01T00:00:00Z");
const DAY = 86400000;
const K = 10;
const PAGE = 16;
const TOLERANCE = 0.005;

export const catalogue = () =>
  read("catalogue.json").map((c) => ({
    id: c.id,
    name: c.name,
    brand: c.brand,
    section: c.section,
    priceKes: c.priceKes,
    views: c.views,
    availability: "available",
    offer: c.offer ? { label: "Offer" } : null,
    createdAt: new Date(NOW - c.daysOld * DAY).toISOString()
  }));

export async function engineOf(name) {
  const mod = await import("../../ui/src/business/serviceFilters.js");
  if (name === "substring") return (services, query) => mod.searchServices(services, query);
  return (services, query) => mod.rankServices(services, query);
}

const dcg = (grades) => grades.reduce((sum, g, i) => sum + (2 ** g - 1) / Math.log2(i + 2), 0);

export function score(queries, services, engine) {
  const rows = queries.map((q) => {
    const ids = engine(services, q.query).map((s) => s.id);
    const rel = q.rel ?? {};
    const top = ids.slice(0, K).map((id) => rel[id] ?? 0);
    const ideal = Object.values(rel).sort((a, b) => b - a).slice(0, K);
    const page = ids.slice(0, PAGE);
    return {
      id: q.id,
      query: q.query,
      empty: Boolean(q.expectEmpty),
      returned: ids.length,
      ndcg: q.expectEmpty ? null : ideal.length ? dcg(top) / dcg(ideal) : 0,
      irrelevant: page.length ? page.filter((id) => !(rel[id] > 0)).length / page.length : 0
    };
  });
  const judged = rows.filter((r) => !r.empty);
  const empties = rows.filter((r) => r.empty);
  const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  return {
    queries: rows.length,
    ndcg10: +mean(judged.map((r) => r.ndcg)).toFixed(4),
    irrelevance16: +mean(rows.filter((r) => r.returned > 0).map((r) => r.irrelevant)).toFixed(4),
    zeroResultRate: +(judged.filter((r) => r.returned === 0).length / Math.max(1, judged.length)).toFixed(4),
    honestEmptyRate: +(empties.filter((r) => r.returned === 0).length / Math.max(1, empties.length)).toFixed(4),
    rows
  };
}

export const worst = (rows, n = 10) =>
  [...rows].sort((a, b) => (a.ndcg ?? 1 - (a.returned > 0 ? 1 : 0)) - (b.ndcg ?? 1 - (b.returned > 0 ? 1 : 0)) || b.irrelevant - a.irrelevant).slice(0, n);

export async function evaluate(engineName) {
  const all = read("queries.json");
  const services = catalogue();
  const engine = await engineOf(engineName);
  const split = (name) => score(all.filter((q) => q.split === name), services, engine);
  return { dev: split("dev"), heldout: split("heldout") };
}

const summary = ({ rows: _rows, ...rest }) => rest;

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const option = (name, fallback) => argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? fallback;

if (import.meta.url === `file://${process.argv[1]}`) {
  const engineName = option("--engine", "shared");
  const result = await evaluate(engineName);
  const report = { engine: engineName, dev: summary(result.dev), heldout: summary(result.heldout) };
  const path = join(here, "baseline.json");
  if (flag("--write-before")) {
    const current = (() => { try { return read("baseline.json"); } catch { return {}; } })();
    writeFileSync(path, `${JSON.stringify({ ...current, before: report }, null, 2)}\n`);
  }
  if (flag("--write-gate")) {
    const current = (() => { try { return read("baseline.json"); } catch { return {}; } })();
    writeFileSync(path, `${JSON.stringify({ ...current, gate: report }, null, 2)}\n`);
  }
  console.log(JSON.stringify(report, null, 2));
  if (flag("--worst")) {
    const all = [...result.dev.rows, ...result.heldout.rows];
    console.log(JSON.stringify(worst(all), null, 2));
  }
  if (flag("--check")) {
    const gate = read("baseline.json").gate;
    const problems = [];
    for (const part of ["dev", "heldout"]) {
      const was = gate[part];
      const now = report[part];
      if (now.ndcg10 < was.ndcg10 - TOLERANCE) problems.push(`${part} ndcg10 ${now.ndcg10} is below ${was.ndcg10}`);
      if (now.irrelevance16 > was.irrelevance16 + TOLERANCE) problems.push(`${part} irrelevance16 ${now.irrelevance16} is above ${was.irrelevance16}`);
      if (now.zeroResultRate > was.zeroResultRate + TOLERANCE) problems.push(`${part} zeroResultRate ${now.zeroResultRate} is above ${was.zeroResultRate}`);
      if (now.honestEmptyRate < was.honestEmptyRate - TOLERANCE) problems.push(`${part} honestEmptyRate ${now.honestEmptyRate} is below ${was.honestEmptyRate}`);
    }
    if (problems.length) {
      console.error(problems.join("\n"));
      process.exit(1);
    }
  }
}
