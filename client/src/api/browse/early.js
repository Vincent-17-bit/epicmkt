const FRESH_MS = 15_000;

export async function takeEarlyBrowse(query) {
  const early = typeof window === "undefined" ? null : window.__epicBrowse?.[query];
  if (!early) return null;
  delete window.__epicBrowse[query];
  if (Date.now() - early.sent > FRESH_MS) return null;
  try {
    return (await early.promise) ?? null;
  } catch {
    return null;
  }
}
