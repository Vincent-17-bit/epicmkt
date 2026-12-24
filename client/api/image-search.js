import { configured } from "./_lib/supabase.js";
import { runSearch, timingHeader, variantParam } from "./_lib/imageSearchCore.js";

export const config = { runtime: "edge" };

export { variantParam };

const DIM = 512;
const MAX_CROPS = 5;

const reply = (body, status = 200, timing) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...(timing ? { "Server-Timing": timing } : {}) }
  });

export function parseEmbedding(value) {
  if (!Array.isArray(value) || value.length !== DIM) return null;
  let sum = 0;
  for (const v of value) {
    if (typeof v !== "number" || !Number.isFinite(v)) return null;
    sum += v * v;
  }
  const norm = Math.sqrt(sum);
  if (!norm) return null;
  return value.map((v) => v / norm);
}

export default async function handler(req) {
  if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
  if (!configured()) return reply({ error: "not_configured" }, 503);
  let body;
  try {
    body = await req.json();
  } catch {
    return reply({ error: "bad_request" }, 400);
  }
  const embedding = parseEmbedding(body?.embedding);
  if (!embedding) return reply({ error: "bad_embedding" }, 400);
  const rawCrops = body?.crops === undefined ? [] : body.crops;
  if (!Array.isArray(rawCrops) || rawCrops.length > MAX_CROPS) return reply({ error: "bad_embedding" }, 400);
  const crops = rawCrops.map(parseEmbedding);
  if (crops.some((c) => !c)) return reply({ error: "bad_embedding" }, 400);
  const limit = Math.min(Math.max(Number.parseInt(body?.limit, 10) || 48, 1), 100);
  try {
    const { results, timing } = await runSearch({ embedding, crops, limit, colors: body?.colors });
    return reply({ results }, 200, timingHeader(timing));
  } catch {
    return reply({ error: "search_failed" }, 502);
  }
}
