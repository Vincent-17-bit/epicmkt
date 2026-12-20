import { queryClient } from "./queryClient.js";
import { getBusiness } from "../api/index.js";

// A store opens at once when its data is already on its way. The moment a shopper points at, touches or focuses a store link,
// the page's code and the store's data start loading; by the time the click lands both are usually there. Same query key and
// freshness as pages/Business.jsx, so the page reads straight from the cache.
export const STORE_STALE = 30_000;
const seen = new Map();

export const loadBusinessPage = () => import("../pages/Business.jsx");

export function storeSlugOf(href) {
  const m = /^\/b\/([^/?#]+)\/?(?:[?#].*)?$/.exec(href ?? "");
  return m ? decodeURIComponent(m[1]) : null;
}

export function prefetchStore(slug) {
  if (!slug) return;
  const last = seen.get(slug) ?? 0;
  if (Date.now() - last < 5_000) return;
  seen.set(slug, Date.now());
  loadBusinessPage().catch(() => {});
  queryClient.prefetchQuery({ queryKey: ["business", slug], queryFn: () => getBusiness(slug), staleTime: STORE_STALE }).catch(() => {});
}

/** One delegated listener for every store link on the site. Returns a cleanup. */
export function watchStoreLinks(root = document) {
  const onIntent = (e) => {
    const a = e.target?.closest?.("a[href]");
    if (a) prefetchStore(storeSlugOf(a.getAttribute("href")));
  };
  const events = ["pointerover", "touchstart", "focusin", "pointerdown"];
  events.forEach((n) => root.addEventListener(n, onIntent, { passive: true, capture: true }));
  const idle = window.requestIdleCallback ?? ((f) => setTimeout(f, 1500));
  idle(() => loadBusinessPage().catch(() => {}));
  return () => events.forEach((n) => root.removeEventListener(n, onIntent, { capture: true }));
}
