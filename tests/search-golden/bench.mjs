import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { EMPTY_SEARCH, searchProducts } from "../../shared/src/search/index.js";

const here = (f) => new URL(f, import.meta.url);
const read = (f) => JSON.parse(readFileSync(here(f), "utf8"));
const SIZE = 10000;
const QUERIES = 50;
const ROUNDS = 5;

const generate = (fixture) => Array.from({ length: SIZE }, (_, i) => {
  const base = fixture[i % fixture.length];
  const lap = Math.floor(i / fixture.length);
  return lap === 0 ? structuredClone(base) : { ...structuredClone(base), id: `b${i}`, slug: `b${i}`, name: `${base.name} ${100 + (i % 899)}`, regularPrice: base.regularPrice + (i % 13) * 50 };
});

const pick = (queries) => {
  const live = queries.filter((q) => !(q.grades.length === 1 && q.grades[0] === "EMPTY"));
  const step = live.length / (QUERIES - 4);
  const chosen = Array.from({ length: QUERIES - 4 }, (_, i) => live[Math.floor(i * step)].q);
  return [...chosen, "helicopter", "submarine", "unicorn", "spaceship"];
};

const pct = (xs, p) => xs[Math.min(xs.length - 1, Math.floor(p * xs.length))];
const stat = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return { median: Math.round(pct(s, 0.5) * 100) / 100, p95: Math.round(pct(s, 0.95) * 100) / 100 };
};

export function bench() {
  const fixture = read("fixture.json");
  const queries = pick(read("queries.json"));
  const cold = [];
  const warm = [];
  for (const q of queries) {
    const products = generate(fixture);
    const t0 = performance.now();
    searchProducts(products, { ...EMPTY_SEARCH, q });
    cold.push(performance.now() - t0);
  }
  for (let r = 0; r < ROUNDS; r++) {
    const products = generate(fixture);
    for (const q of queries) searchProducts(products, { ...EMPTY_SEARCH, q });
    for (const q of queries) {
      const t0 = performance.now();
      searchProducts(products, { ...EMPTY_SEARCH, q });
      warm.push(performance.now() - t0);
    }
  }
  return { products: SIZE, queries: queries.length, coldMs: stat(cold), warmMs: stat(warm) };
}

const result = bench();
console.log(JSON.stringify(result));
if (process.argv.includes("--save")) {
  mkdirSync(here("out/"), { recursive: true });
  writeFileSync(here(process.argv.includes("--baseline") ? "bench-baseline.json" : "out/bench.json"), `${JSON.stringify(result, null, 1)}\n`);
}
