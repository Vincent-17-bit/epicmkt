import { useEffect, useState } from "react";
import { getLegalDoc, getSiteFaqs } from "../api/content/index.js";
import { contentLocale } from "../lib/contentLocale.js";

// Database content with the built-in text as the offline fallback. The built-in text renders at once; if the database answers with
// something, that replaces it; on an error or an empty answer nothing changes, so a page is never blank and never waits on the network.
// (Plain state rather than a query, so these pages need no provider and a failed call stays silent.)
const cache = new Map();
function useRemote(cacheKey, load) {
  const [value, setValue] = useState(() => cache.get(cacheKey) ?? null);
  useEffect(() => {
    let live = true;
    load().then((v) => { if (live && v) { cache.set(cacheKey, v); setValue(v); } }).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);
  return value;
}

/** { key, locale, region, version, title, body, key_points, match } or null. */
export function useLegalDoc(key) {
  const { locale, region } = contentLocale();
  return useRemote(`legal|${key}|${locale}|${region}`, () => getLegalDoc({ key, locale, region }));
}

/** { locale, region, match, groups: [{ id, title, items: [{ id, q, a, link }] }] } or null. */
export function useSiteFaqs() {
  const { locale, region } = contentLocale();
  return useRemote(`faqs|${locale}|${region}`, () => getSiteFaqs({ locale, region }));
}

export const clearContentCache = () => cache.clear();
