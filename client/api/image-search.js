import { configured, rpc } from "./_lib/supabase.js";
import { mergeCrops } from "./_lib/mergeCrops.js";
import { MODEL_KEY } from "./_lib/model.js";
import { parseColors, parseHints, rerank } from "./_lib/rerank.js";

export const config = { runtime: "edge" };

const DIM = 512;
const MAX_CROPS = 5;
const floor = () => {
  const n = Number(typeof process !== "undefined" ? process.env?.IMAGE_SEARCH_MIN : undefined);
  return Number.isFinite(n) && n > 0 && n < 1 ? n : 0.725;
};

const textWeight = () => {
  const n = Number(typeof process !== "undefined" ? process.env?.IMAGE_SEARCH_TEXT_WEIGHT : undefined);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : 0.5;
};

const typeBoost = () => {
  const n = Number(typeof process !== "undefined" ? process.env?.IMAGE_SEARCH_TYPE_BOOST : undefined);
  return Number.isFinite(n) && n >= 0 && n <= 0.5 ? n : 0;
};

const margin = () => {
  const n = Number(typeof process !== "undefined" ? process.env?.IMAGE_SEARCH_MARGIN : undefined);
  return Number.isFinite(n) && n >= 0 && n < 1 ? n : 0.06;
};

const boost = (name) => {
  const n = Number(typeof process !== "undefined" ? process.env?.[name] : undefined);
  return Number.isFinite(n) && n >= 0 && n <= 0.1 ? n : 0.02;
};

const variantMargin = () => {
  const n = Number(typeof process !== "undefined" ? process.env?.IMAGE_SEARCH_VARIANT_MARGIN : undefined);
  return Number.isFinite(n) && n >= 0 && n < 1 ? n : 0.04;
};

export const variantParam = (value) => (typeof value === "string" && /^[A-Za-z0-9._-]{1,200}$/.test(value) ? value : null);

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
  const ask = async (vector) => {
    const rows = await rpc("search_items_by_image", { p_embedding: `[${vector.join(",")}]`, p_limit: limit, p_model: MODEL_KEY, p_min: floor(), p_margin: margin(), p_text_weight: textWeight(), p_variant_margin: variantMargin(), ...(typeBoost() > 0 ? { p_type_boost: typeBoost() } : {}) });
    return (Array.isArray(rows) ? rows : []).map((r) => ({ id: r.item_id, similarity: Number(r.similarity), typeId: r.type_id ?? null, typeName: r.type_name ?? null, restricted: r.restricted === true, variantParam: r.restricted === true ? null : variantParam(r.variant_param) }));
  };
  const t0 = performance.now();
  try {
    const [full, ...rest] = await Promise.all([embedding, ...crops].map(ask));
    const t1 = performance.now();
    const merged = rest.length ? mergeCrops(full, rest, { floor: floor() }).slice(0, limit) : full;
    const colors = parseColors(body?.colors);
    const colorBoost = colors.length ? boost("IMAGE_SEARCH_COLOR_BOOST") : 0;
    const tagBoost = boost("IMAGE_SEARCH_TAG_BOOST");
    if (!merged.length || (colorBoost === 0 && tagBoost === 0)) return reply({ results: merged }, 200, `search;dur=${(t1 - t0).toFixed(0)}`);
    try {
      const hints = parseHints(await rpc("image_search_hints", { p_embedding: `[${embedding.join(",")}]`, p_ids: merged.map((r) => r.id), p_model: MODEL_KEY }));
      const t2 = performance.now();
      return reply({ results: rerank(merged, hints, { colors, colorBoost, tagBoost }) }, 200, `search;dur=${(t1 - t0).toFixed(0)}, hints;dur=${(t2 - t1).toFixed(0)}`);
    } catch {
      return reply({ results: merged }, 200, `search;dur=${(t1 - t0).toFixed(0)}`);
    }
  } catch {
    return reply({ error: "search_failed" }, 502);
  }
}
