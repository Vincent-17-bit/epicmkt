import { readFile } from "node:fs/promises";
import { arrange } from "../../client/src/lib/imageResults.js";

export const STRONG = 0.78;
export const BEST_MARGIN = 0.05;

export const clean = (site) => String(site ?? "").replace(/\/+$/, "");

export async function searchLive({ site, embedding, send = globalThis.fetch }) {
  const started = performance.now();
  const res = await send(`${clean(site)}/api/image-search`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ embedding, limit: 48 })
  });
  const ms = performance.now() - started;
  if (!res.ok) throw new Error(`site answered ${res.status}`);
  const { results = [] } = await res.json();
  return { results, ms };
}

export function describe(results, names) {
  const found = results.map((r) => ({ id: r.id, name: names.get(r.id) ?? r.id, similarity: r.similarity, restricted: r.restricted === true, variantParam: r.variantParam ?? null }));
  const { lead, open, restricted } = arrange(found, { strong: STRONG, margin: BEST_MARGIN });
  const lines = [];
  if (!found.length) lines.push("shopper sees: No matching products");
  else if (lead) lines.push(`shopper sees: Best match "${lead.best.name}"${lead.best.variantParam ? ` (opens variant ${lead.best.variantParam})` : ""}`);
  else if (!open.length && restricted.length) lines.push("shopper sees: no highlighted tile, only Similar with the strength notice");
  else lines.push("shopper sees: no Best match, a list of closest options");
  found.slice(0, 8).forEach((p, i) => lines.push(`  ${String(i + 1).padStart(2)}. ${p.similarity.toFixed(3)}  ${p.name}${p.restricted ? "  [restricted]" : ""}${p.variantParam ? `  [variant ${p.variantParam}]` : ""}`));
  if (found.length > 8) lines.push(`  ... ${found.length - 8} more`);
  return lines.join("\n");
}

export async function tryPhoto({ file, embed, site, names, send }) {
  const buffer = await readFile(file);
  const t0 = performance.now();
  const embedding = await embed(buffer);
  const embedMs = performance.now() - t0;
  const { results, ms } = await searchLive({ site, embedding, send });
  const lookup = await names(results.map((r) => r.id));
  return { file, embedMs, ms, text: describe(results, lookup) };
}
