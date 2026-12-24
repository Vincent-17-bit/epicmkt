import * as flashApi from "../flash/index.js";
import { isLive } from "../flash/mode.js";
import { foundFor } from "../../lib/imageEmbed.js";
import { shapeProduct } from "./shape.js";

const TIMEOUT_MS = 12000;
const LIST_MS = 60_000;
let list = null;

function fullList() {
  if (list && Date.now() - list.at < LIST_MS) return list.promise;
  const promise = flashApi.getAllProducts();
  list = { at: Date.now(), promise };
  promise.catch(() => {
    if (list?.promise === promise) list = null;
  });
  return promise;
}

export const warmCatalog = () => {
  if (isLive()) fullList().catch(() => {});
};

export const STRONG = 0.78;
export const BEST_MARGIN = 0.05;

async function fetchResults(embedding, { limit, crops, colors }) {
  const res = await fetch("/api/image-search", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ embedding, limit, ...(crops.length ? { crops } : {}), ...(colors.length ? { colors } : {}) }),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!res.ok) throw new Error(`image_search_${res.status}`);
  const { results = [] } = await res.json();
  return results;
}

export async function searchByImage(embedding, { limit = 48, crops = [], colors = [] } = {}) {
  if (!isLive()) return { products: [], demo: true };
  const results = foundFor(embedding) ?? (await fetchResults(embedding, { limit, crops, colors }));
  if (!results.length) return { products: [], demo: false };
  const all = await fullList();
  const byId = new Map(all.map((p) => [p.id ?? p.item?.id, p]));
  const products = results
    .map((r) => {
      const p = byId.get(r.id);
      return p ? { ...shapeProduct(p), similarity: r.similarity, typeId: r.typeId ?? null, typeName: r.typeName ?? null, restricted: r.restricted === true, variantParam: r.restricted === true ? null : r.variantParam ?? null } : null;
    })
    .filter(Boolean);
  return { products, demo: false, catalog: () => all.map(shapeProduct) };
}
