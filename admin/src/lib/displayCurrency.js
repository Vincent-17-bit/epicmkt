import { useSyncExternalStore } from "react";
import { DEFAULT_KES_PER_USD, getKesPerUsd, isCurrency, setDisplayCurrency, setKesPerUsd, subscribeCurrency } from "@epicmkt/shared";

// The admin reads money in one of three ways: each shop's own currency as saved ("own", the default), or everything in KES, or
// everything in USD. Display only: nothing here changes what is stored. Plan fees and payments are always KES amounts, so with
// KES or USD chosen they convert like any other amount.
export const VIEWS = ["own", "KES", "USD"];
const KEY = "epicmkt.admin.viewCurrency";
const RATE_KEY = "epicmkt.admin.kesPerUsd";
const FRESH_MS = 6 * 60 * 60 * 1000;

let view = "own";
let live = false;
const listeners = new Set();
const tell = () => listeners.forEach((fn) => fn());
const apply = () => setDisplayCurrency(view === "USD" ? "USD" : "KES");

try {
  const saved = localStorage.getItem(KEY);
  if (VIEWS.includes(saved)) view = saved;
  const rate = JSON.parse(localStorage.getItem(RATE_KEY) ?? "null");
  if (Number.isFinite(rate?.kesPerUsd) && rate.kesPerUsd > 0) {
    setKesPerUsd(rate.kesPerUsd);
    live = true;
  }
} catch {
  /* private mode: the defaults apply */
}
apply();

export const getAdminView = () => view;
/** "own", "KES" or "USD". */
export function setAdminView(next) {
  if (!VIEWS.includes(next) || next === view) return view;
  view = next;
  apply();
  try {
    localStorage.setItem(KEY, view);
  } catch {
    /* kept for this visit only */
  }
  tell();
  return view;
}

const subscribe = (fn) => {
  listeners.add(fn);
  const off = subscribeCurrency(fn);
  return () => {
    listeners.delete(fn);
    off();
  };
};
export const useAdminView = () => useSyncExternalStore(subscribe, getAdminView, getAdminView);
export const useKesPerUsd = () => useSyncExternalStore(subscribe, getKesPerUsd, getKesPerUsd);
export const useRateIsLive = () => useSyncExternalStore(subscribe, () => live, () => live);
export { DEFAULT_KES_PER_USD, isCurrency };

/** Today's rate from /api/rate, at most every few hours per device. A failure keeps whatever rate is in use. */
export async function refreshRate({ fetcher = fetch, now = Date.now() } = {}) {
  try {
    const saved = JSON.parse(localStorage.getItem(RATE_KEY) ?? "null");
    if (saved && Number.isFinite(saved.at) && now - saved.at < FRESH_MS) return saved.kesPerUsd;
  } catch {
    /* read the network instead */
  }
  try {
    const res = await fetcher("/api/rate", { headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    const body = await res.json();
    if (!Number.isFinite(body?.kesPerUsd) || body.kesPerUsd <= 0) return null;
    setKesPerUsd(body.kesPerUsd);
    live = true;
    try {
      localStorage.setItem(RATE_KEY, JSON.stringify({ kesPerUsd: body.kesPerUsd, at: now }));
    } catch {
      /* fetched again next visit */
    }
    tell();
    return body.kesPerUsd;
  } catch {
    return null;
  }
}

export const resetAdminViewForTests = () => {
  view = "own";
  live = false;
  apply();
};
