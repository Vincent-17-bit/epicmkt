import { queryClient } from "./queryClient.js";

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
  import("../api/index.js")
    .then(({ getBusiness }) => queryClient.prefetchQuery({ queryKey: ["business", slug], queryFn: () => getBusiness(slug), staleTime: STORE_STALE }))
    .catch(() => {});
}

/** One delegated listener for every store link on the site. Returns a cleanup. */
export function watchStoreLinks(root = document) {
  try {
    return start(root);
  } catch {
    return () => {}; // a speed-up must never be able to break the page
  }
}

function start(root) {
  const onIntent = (e) => {
    const a = e.target?.closest?.("a[href]");
    if (a) prefetchStore(storeSlugOf(a.getAttribute("href")));
  };
  const events = ["pointerover", "touchstart", "focusin", "pointerdown"];
  events.forEach((n) => root.addEventListener(n, onIntent, { passive: true, capture: true }));
  // Phones have no hover, and a touch gives only a moment's head start. So the store links on screen are warmed ahead of the tap:
  // each one that scrolls into view is prefetched, a few at a time, never the whole list.
  const stopView = watchVisible(root);
  const idle = window.requestIdleCallback ?? ((f) => setTimeout(f, 1500));
  idle(() => loadBusinessPage().catch(() => {}));
  return () => {
    stopView();
    events.forEach((n) => root.removeEventListener(n, onIntent, { capture: true }));
  };
}

const VIEW_CAP = 12;

function watchVisible(root) {
  if (typeof IntersectionObserver === "undefined" || typeof MutationObserver === "undefined") return () => {};
  const slow = navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType ?? "");
  if (slow) return () => {};
  let started = 0;
  const watched = new WeakSet();
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      io.unobserve(entry.target);
      if (started >= VIEW_CAP) continue;
      const slug = storeSlugOf(entry.target.getAttribute("href"));
      if (!slug) continue;
      started += 1;
      // A visible card waits half a second: a fast scroll past it does not start a read.
      setTimeout(() => prefetchStore(slug), 400);
    }
  }, { rootMargin: "0px 0px 200px 0px", threshold: 0.6 });
  const scan = () => {
    root.querySelectorAll?.('a[href^="/b/"]').forEach((a) => {
      if (watched.has(a) || !storeSlugOf(a.getAttribute("href"))) return;
      watched.add(a);
      io.observe(a);
    });
  };
  scan();
  let timer = 0;
  const mo = new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(scan, 250);
  });
  mo.observe(root.body ?? root, { childList: true, subtree: true });
  return () => {
    clearTimeout(timer);
    io.disconnect();
    mo.disconnect();
  };
}
