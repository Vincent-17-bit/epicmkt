import { ApiError } from "./errors.js";

// The live backend brings all of Supabase with it, about half of what the sign-in page used to download.
// It is loaded on first use instead. Every call here is already asynchronous, except `subscribe`, handled below.

const load = () =>
  import("./live.js").catch((e) => {
    throw new ApiError("service_unreachable", e?.message);
  });

// Where supabase-js keeps the sign-in. No saved sign-in means "signed out", with nothing to download to find that out.
const savedSignInKey = () => `sb-${new URL(import.meta.env.VITE_SUPABASE_URL).hostname.split(".")[0]}-auth-token`;

export const mayHaveSession = () => {
  try {
    return localStorage.getItem(savedSignInKey()) !== null || window.location.hash.includes("access_token=");
  } catch {
    return true; // cannot tell (private mode, or no URL configured): ask Supabase
  }
};

export const preloadLive = () => {
  load().catch(() => {}); // the call that needs it reports the failure
};

const calls = {
  hasSession: () => (mayHaveSession() ? load().then((live) => live.hasSession()) : Promise.resolve(false)),
  // Returns its unsubscribe function at once, as the live one does.
  subscribe: (...args) => {
    let off;
    let cancelled = false;
    load().then(
      (live) => { if (!cancelled) off = live.subscribe(...args); },
      (e) => console.error("Live updates could not start", e),
    );
    return () => { cancelled = true; off?.(); };
  },
};

export const lazyLive = new Proxy(calls, {
  get: (target, name) => target[name] ?? ((...args) => load().then((live) => live[name](...args))),
});

// A signed-in seller needs it straight away: start now, not after the first screen asks.
if (import.meta.env.PROD && mayHaveSession()) preloadLive();
