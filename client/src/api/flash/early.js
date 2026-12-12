// index.html starts the flash-sales request the moment the page is parsed (earlyFlashFetch in vite.config.js) and leaves the pending
// answer on window. Without it the request could only start after the app (a few hundred KB) had downloaded, parsed and run, and the
// first picture on the page waited behind all of that. There are two answers, depending on the address the visitor opened:
//   window.__epicFlash      every shop's sales (any page but a store page)
//   window.__epicFlashShop  one store's sales, for /b/<slug>, with the slug it was asked for
//
// Each answer is used once, and only while it is fresh. Anything missing, late or failed returns null, and the app asks Supabase itself
// exactly as it always did, so this can only make a first load faster, never wrong.
const FRESH_MS = 15_000;

async function settle(early) {
  if (Date.now() - early.sent > FRESH_MS) return null;
  try {
    const result = await early.promise;
    return result && Array.isArray(result.rows) && Date.now() - result.receivedAt <= FRESH_MS ? result : null;
  } catch {
    return null;
  }
}

export async function takeEarlyFlashRows() {
  const early = typeof window === "undefined" ? null : window.__epicFlash;
  if (!early) return null;
  window.__epicFlash = null;
  return settle(early);
}

/** This store's sales (rows of public_flash_sales), if the page asked for them for exactly this slug. */
export async function takeEarlyShopFlashRows(slug) {
  const early = typeof window === "undefined" ? null : window.__epicFlashShop;
  if (!early || !slug || early.slug !== slug) return null;
  window.__epicFlashShop = null;
  return settle(early);
}
