import { rpc } from "./supabase.js";
import { mergeCrops } from "./mergeCrops.js";
import { MODEL_KEY } from "./model.js";
import { parseColors, parseHints, rerank } from "./rerank.js";

const setting = (name) => Number(typeof process !== "undefined" ? process.env?.[name] : undefined);

export const floor = () => {
  const n = setting("IMAGE_SEARCH_MIN");
  return Number.isFinite(n) && n > 0 && n < 1 ? n : 0.725;
};

const textWeight = () => {
  const n = setting("IMAGE_SEARCH_TEXT_WEIGHT");
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : 0.5;
};

const typeBoost = () => {
  const n = setting("IMAGE_SEARCH_TYPE_BOOST");
  return Number.isFinite(n) && n >= 0 && n <= 0.5 ? n : 0;
};

const margin = () => {
  const n = setting("IMAGE_SEARCH_MARGIN");
  return Number.isFinite(n) && n >= 0 && n < 1 ? n : 0.06;
};

const boost = (name) => {
  const n = setting(name);
  return Number.isFinite(n) && n >= 0 && n <= 0.1 ? n : 0.02;
};

const variantMargin = () => {
  const n = setting("IMAGE_SEARCH_VARIANT_MARGIN");
  return Number.isFinite(n) && n >= 0 && n < 1 ? n : 0.04;
};

export const variantParam = (value) => (typeof value === "string" && /^[A-Za-z0-9._-]{1,200}$/.test(value) ? value : null);

let rankedMissing = false;

const shape = (rows) => (Array.isArray(rows) ? rows : []).map((r) => ({ id: r.item_id, similarity: Number(r.similarity), typeId: r.type_id ?? null, typeName: r.type_name ?? null, restricted: r.restricted === true, variantParam: r.restricted === true ? null : variantParam(r.variant_param) }));

const searchArgs = (vector, limit) => ({ p_embedding: `[${vector.join(",")}]`, p_limit: limit, p_model: MODEL_KEY, p_min: floor(), p_margin: margin(), p_text_weight: textWeight(), p_variant_margin: variantMargin(), ...(typeBoost() > 0 ? { p_type_boost: typeBoost() } : {}) });

export async function runSearch({ embedding, crops = [], limit = 48, colors: rawColors = [] }) {
  const colors = parseColors(rawColors);
  const colorBoost = colors.length ? boost("IMAGE_SEARCH_COLOR_BOOST") : 0;
  const tagBoost = boost("IMAGE_SEARCH_TAG_BOOST");
  if (!crops.length && !rankedMissing && (colorBoost > 0 || tagBoost > 0)) {
    const start = performance.now();
    try {
      const out = await rpc("search_items_by_image_ranked", searchArgs(embedding, limit));
      const found = shape(out?.rows);
      const timing = { search: performance.now() - start, hints: 0 };
      if (!found.length) return { results: found, timing };
      return { results: rerank(found, parseHints(out?.hints), { colors, colorBoost, tagBoost }), timing };
    } catch (error) {
      if (String(error?.message) === "supabase_404") rankedMissing = true;
    }
  }
  const ask = async (vector) => shape(await rpc("search_items_by_image", searchArgs(vector, limit)));
  const t0 = performance.now();
  const [full, ...rest] = await Promise.all([embedding, ...crops].map(ask));
  const t1 = performance.now();
  const merged = rest.length ? mergeCrops(full, rest, { floor: floor() }).slice(0, limit) : full;
  const timing = { search: t1 - t0, hints: 0 };
  if (!merged.length || (colorBoost === 0 && tagBoost === 0)) return { results: merged, timing };
  try {
    const hints = parseHints(await rpc("image_search_hints", { p_embedding: `[${embedding.join(",")}]`, p_ids: merged.map((r) => r.id), p_model: MODEL_KEY }));
    timing.hints = performance.now() - t1;
    return { results: rerank(merged, hints, { colors, colorBoost, tagBoost }), timing };
  } catch {
    return { results: merged, timing };
  }
}

export const timingHeader = (timing) => `search;dur=${timing.search.toFixed(0)}${timing.hints ? `, hints;dur=${timing.hints.toFixed(0)}` : ""}`;
