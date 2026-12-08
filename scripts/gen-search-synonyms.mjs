import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SYNONYMS } from "../shared/src/search/search.js";

const here = dirname(fileURLToPath(import.meta.url));
export const FILE = join(here, "..", "supabase", "migrations", "0188_search_synonyms.sql");

const key = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const queryToken = (t) => (t.length > 4 && /ies$/.test(t) ? t.slice(0, -3) : t.length > 4 && /(sses|shes|ches|xes)$/.test(t) ? t.slice(0, -2) : t.length > 3 && /[^s]s$/.test(t) ? t.slice(0, -1) : t);

export function rows() {
  const out = new Map();
  for (const [from, list] of Object.entries(SYNONYMS)) {
    const f = queryToken(key(from));
    if (!f || f.includes(" ")) continue;
    list.forEach((to, i) => {
      const t = key(to);
      if (!t || t === f) return;
      const weight = Math.max(0.2, Math.round((0.6 - 0.05 * i) * 100) / 100);
      const id = `${f}|${t}`;
      if (!out.has(id) || out.get(id).weight < weight) out.set(id, { from: f, to: t, weight });
    });
  }
  return [...out.values()].sort((a, b) => a.from.localeCompare(b.from) || b.weight - a.weight || a.to.localeCompare(b.to));
}

export function build() {
  const values = rows().map((r) => `  ('${r.from}', '${r.to}', ${r.weight})`).join(",\n");
  return `-- 0188_search_synonyms.sql
-- One-way weighted synonyms for the database search path: a shopper's word may also be matched by up to 3 words of the same meaning
-- ("couch" finds "Sofa"). The exact word always ranks above any synonym (search_item_ids, 0189). Generated from the lists the
-- snapshot search already uses (shared/src/search/search.js SYNONYMS) by scripts/gen-search-synonyms.mjs; weight falls from 0.6 with
-- each place down a word's list, so the first listed is the strongest. Not search_synonyms (0146), which merges trending variants.
-- Edit the table in a later migration, not this file.

create table if not exists public.search_word_synonyms (
  from_word text not null check (from_word ~ '^[a-z0-9]+$' and char_length(from_word) <= 40),
  to_word text not null check (to_word ~ '^[a-z0-9]+( [a-z0-9]+)*$' and char_length(to_word) <= 60),
  weight real not null default 0.5 check (weight > 0 and weight <= 1),
  primary key (from_word, to_word)
);
alter table public.search_word_synonyms enable row level security;
revoke all on public.search_word_synonyms from public, anon, authenticated;

insert into public.search_word_synonyms (from_word, to_word, weight) values
${values}
on conflict (from_word, to_word) do nothing;
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--check")) {
    if (readFileSync(FILE, "utf8") !== build()) {
      console.error("0188_search_synonyms.sql is out of date: run node scripts/gen-search-synonyms.mjs");
      process.exit(1);
    }
  } else writeFileSync(FILE, build());
}
