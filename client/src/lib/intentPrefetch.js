// Start loading a product page the moment someone shows they are about to open it: a finger going down on a product card, the pointer
// resting over it, or keyboard focus. A tap takes 100-300 ms to become a click, and a mouse hover lasts longer, so by the time the page
// opens its data is already on the way. One delegated listener, no change to any card. The reads are the ones the page itself would make
// (lib/earlyItem.js hands the answer over once), so nothing extra is fetched when the visit goes ahead, and a hover that is not followed by
// a click costs one small read.
import { getBusinessLite } from "../api/index.js";
import { startEarlyItem } from "./earlyItem.js";

const ITEM_PATH = /^\/b\/([^/?#]+)\/i\/([^/?#]+)\/?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const seen = new Map();
const AGAIN_MS = 10_000;

export function itemTarget(href) {
  try {
    const url = new URL(href, "http://x");
    const m = ITEM_PATH.exec(url.pathname);
    if (!m) return null;
    const slug = decodeURIComponent(m[1]);
    const itemId = decodeURIComponent(m[2]);
    return UUID.test(itemId) ? { slug, itemId } : null;
  } catch { return null; }
}

export function installIntentPrefetch(queryClient, target = document) {
  const warm = (event) => {
    const link = event.target?.closest?.("a[href]");
    if (!link || link.target === "_blank") return;
    const found = itemTarget(link.getAttribute("href"));
    if (!found) return;
    const key = `${found.slug}/${found.itemId}`;
    if (Date.now() - (seen.get(key) ?? 0) < AGAIN_MS) return;
    seen.set(key, Date.now());
    if (navigator.connection?.saveData) return;
    startEarlyItem(found.slug, found.itemId);
    queryClient.prefetchQuery({ queryKey: ["business-lite", found.slug], queryFn: () => getBusinessLite(found.slug), staleTime: 60_000, retry: false });
  };
  const options = { capture: true, passive: true };
  const over = (e) => e.pointerType !== "touch" && warm(e);
  target.addEventListener("pointerover", over, options);
  target.addEventListener("pointerdown", warm, options);
  target.addEventListener("focusin", warm, options);
  return () => {
    target.removeEventListener("pointerover", over, options);
    target.removeEventListener("pointerdown", warm, options);
    target.removeEventListener("focusin", warm, options);
  };
}
