import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { EMPTY_SEARCH, searchProducts } from "../../shared/src/search/index.js";

const here = (f) => new URL(f, import.meta.url);
const read = (f) => JSON.parse(readFileSync(here(f), "utf8"));
const RULE = /^([a-z0-9-]+)(?:~([^<@=]+))?(?:<(\d+))?(?:@([a-z]+))?=([012])$/;

export const parse = (rules) => rules.map((r) => {
  const m = RULE.exec(r);
  if (!m) throw new Error(`bad rule: ${r}`);
  return { type: m[1], name: m[2] ? new RegExp(m[2], "i") : null, max: m[3] ? Number(m[3]) : null, town: m[4] ?? null, grade: Number(m[5]) };
});

export const gradeOf = (rules, p) => {
  for (const r of rules) {
    if (p.productTypeId !== r.type) continue;
    if (r.name && !r.name.test(p.name)) continue;
    if (r.max !== null && !(p.regularPrice < r.max)) continue;
    if (r.town && p.business.town.toLowerCase() !== r.town) continue;
    return r.grade;
  }
  return 0;
};

const gain = (g) => 2 ** g - 1;
const dcg = (grades) => grades.reduce((s, g, i) => s + gain(g) / Math.log2(i + 2), 0);

export function evaluate(products, queries) {
  const rows = queries.map((entry) => {
    const empty = entry.grades.length === 1 && entry.grades[0] === "EMPTY";
    const res = searchProducts(products, { ...EMPTY_SEARCH, q: entry.q });
    const shown = res.items.slice(0, 16);
    if (empty) {
      return { q: entry.q, tag: entry.tag, split: entry.split, empty, total: res.total, ndcg: res.total === 0 ? 1 : 0, irrelevance: shown.length ? 1 : 0, zero: false, top: shown.slice(0, 3).map((p) => p.name) };
    }
    const rules = parse(entry.grades);
    const all = products.map((p) => gradeOf(rules, p)).sort((a, b) => b - a).slice(0, 10);
    const ideal = dcg(all);
    if (!ideal) throw new Error(`no relevant item in fixture for "${entry.q}"`);
    const grades = shown.map((p) => gradeOf(rules, p));
    return {
      q: entry.q, tag: entry.tag, split: entry.split, empty, total: res.total,
      ndcg: dcg(grades.slice(0, 10)) / ideal,
      irrelevance: grades.length ? grades.filter((g) => g === 0).length / grades.length : 0,
      zero: res.total === 0,
      top: shown.slice(0, 3).map((p) => p.name)
    };
  });
  return rows;
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pts = (x) => Math.round(x * 1000) / 10;

export function summarise(rows) {
  const answerable = rows.filter((r) => !r.empty);
  const honest = rows.filter((r) => r.empty);
  return {
    queries: rows.length,
    ndcg10: pts(mean(rows.map((r) => r.ndcg))),
    irrelevance16: pts(mean(rows.map((r) => r.irrelevance))),
    zeroResult: pts(mean(answerable.map((r) => (r.zero ? 1 : 0)))),
    honestEmpty: honest.length ? pts(mean(honest.map((r) => (r.total === 0 ? 1 : 0)))) : null
  };
}

const splits = (rows) => ({ tune: summarise(rows.filter((r) => r.split === "tune")), heldout: summarise(rows.filter((r) => r.split === "heldout")), all: summarise(rows) });

const worst = (rows, n = 10) => [...rows].sort((a, b) => a.ndcg - b.ndcg || b.irrelevance - a.irrelevance).slice(0, n).map((r) => ({ q: r.q, split: r.split, ndcg10: pts(r.ndcg), irrelevance16: pts(r.irrelevance), total: r.total, top: r.top }));

const table = (s) => {
  const head = ["split", "queries", "NDCG@10", "irrelevance@16", "zero-result", "honest-empty"];
  const lines = Object.entries(s).map(([k, v]) => [k, v.queries, v.ndcg10, v.irrelevance16, v.zeroResult, v.honestEmpty ?? "-"].join(" | "));
  return [head.join(" | "), head.map(() => "---").join(" | "), ...lines].join("\n");
};

const TOLERANCE = 1;

function main() {
  const args = process.argv.slice(2);
  const products = read("fixture.json");
  const queries = read("queries.json");
  const rows = evaluate(products, queries);
  const summary = splits(rows);
  const report = { summary, worst: worst(rows), worstHeldout: worst(rows.filter((r) => r.split === "heldout")) };
  mkdirSync(here("out/"), { recursive: true });
  writeFileSync(here("out/report.json"), `${JSON.stringify({ ...report, rows }, null, 1)}\n`);
  console.log(table(summary));
  console.log("\nworst 10 queries\n");
  console.log(["query", "split", "NDCG@10", "irrelevance@16", "results", "top 3"].join(" | "));
  for (const w of report.worst) console.log([w.q, w.split, w.ndcg10, w.irrelevance16, w.total, w.top.join(" ; ")].join(" | "));
  if (args.includes("--update-baseline")) {
    writeFileSync(here("baseline.json"), `${JSON.stringify({ summary: { tune: summary.tune, heldout: summary.heldout, all: summary.all } }, null, 1)}\n`);
    console.log("\nbaseline updated");
    return;
  }
  if (args.includes("--check")) {
    const base = read("baseline.json").summary.heldout;
    const now = summary.heldout;
    const fails = [];
    if (now.ndcg10 < base.ndcg10 - TOLERANCE) fails.push(`held-out NDCG@10 ${now.ndcg10} is more than ${TOLERANCE} below baseline ${base.ndcg10}`);
    if (now.irrelevance16 > base.irrelevance16 + TOLERANCE) fails.push(`held-out irrelevance@16 ${now.irrelevance16} is more than ${TOLERANCE} above baseline ${base.irrelevance16}`);
    if (fails.length) {
      console.error(`\n${fails.join("\n")}`);
      process.exit(1);
    }
    console.log(`\nheld-out within ${TOLERANCE} point of baseline (NDCG@10 ${now.ndcg10} vs ${base.ndcg10}, irrelevance@16 ${now.irrelevance16} vs ${base.irrelevance16})`);
  }
}

import { fileURLToPath } from "node:url";
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
