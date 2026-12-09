// The database copy of the synonym table (shared/src/search/synonyms.js) as the INSERT inside migration 0187.
//   node scripts/synonyms-sql.mjs --write   rewrites the generated block of the migration
//   node scripts/synonyms-sql.mjs           prints it
// scripts/synonyms-sql.test.mjs fails when the migration and the table drift apart.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SYNONYM_ENTRIES, stemWord } from "../shared/src/search/synonyms.js";

const here = dirname(fileURLToPath(import.meta.url));
export const MIGRATION = join(here, "..", "supabase", "migrations", "0184_search_word_synonyms.sql");
export const BEGIN = "-- BEGIN GENERATED synonyms (node scripts/synonyms-sql.mjs --write)";
export const END = "-- END GENERATED synonyms";

/** The rows as the database keeps them: both words stemmed, one row per pair (the strongest weight), kinds kept. */
export function synonymRows() {
  const rows = new Map();
  for (const e of SYNONYM_ENTRIES) {
    const from = stemWord(e.from);
    const to = stemWord(e.to);
    if (from === to) continue;
    const key = `${from}>${to}`;
    const have = rows.get(key);
    if (!have || e.weight > have.weight) rows.set(key, { from, to, weight: e.weight, kinds: e.kinds ?? null });
  }
  return [...rows.values()].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
}

export function generatedBlock() {
  const values = synonymRows().map((r) => `  ('${r.from}', '${r.to}', ${r.weight}, ${r.kinds ? `array[${r.kinds.map((k) => `'${k}'`).join(", ")}]` : "null"})`);
  return [BEGIN, "insert into public.search_word_synonyms (from_key, to_key, weight, kinds) values", values.join(",\n"), "on conflict (from_key, to_key) do update set weight = excluded.weight, kinds = excluded.kinds;", END].join("\n");
}

export const currentBlock = (text) => {
  const a = text.indexOf(BEGIN);
  const b = text.indexOf(END);
  return a < 0 || b < 0 ? null : text.slice(a, b + END.length);
};

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes("--write")) {
    const text = readFileSync(MIGRATION, "utf8");
    const old = currentBlock(text);
    if (!old) throw new Error("the migration has no generated block");
    writeFileSync(MIGRATION, text.replace(old, () => generatedBlock()));
    console.log(`wrote ${synonymRows().length} rows to ${MIGRATION}`);
  } else console.log(generatedBlock());
}
