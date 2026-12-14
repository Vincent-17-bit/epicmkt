import { useSyncExternalStore } from "react";
import { CURRENCIES, getKesPerUsd, isCurrency, setKesPerUsd, subscribeCurrency } from "@epicmkt/shared";

// Which currency the seller types prices in: shillings or dollars, nothing else. Remembered on this device only.
const KEY = "epicmkt.seller.priceCurrency";
const RATE_KEY = "epicmkt.seller.kesPerUsd";
const FRESH_MS = 6 * 60 * 60 * 1000;

let entry = "KES";
let live = false;
const listeners = new Set();
const tell = () => listeners.forEach((fn) => fn());

try {
  const saved = localStorage.getItem(KEY);
  if (isCurrency(saved)) entry = saved;
  const rate = JSON.parse(localStorage.getItem(RATE_KEY) ?? "null");
  if (Number.isFinite(rate?.kesPerUsd) && rate.kesPerUsd > 0) {
    setKesPerUsd(rate.kesPerUsd);
    live = true;
  }
} catch {
  /* private mode: the defaults apply */
}

export const PRICE_CURRENCIES = CURRENCIES;
export const getEntryCurrency = () => entry;

export function setEntryCurrency(code) {
  if (!isCurrency(code) || code === entry) return;
  entry = code;
  try {
    localStorage.setItem(KEY, code);
  } catch {
    /* kept for this visit only */
  }
  tell();
}

const subscribe = (fn) => {
  listeners.add(fn);
  const off = subscribeCurrency(fn);
  return () => {
    listeners.delete(fn);
    off();
  };
};

export const useEntryCurrency = () => useSyncExternalStore(subscribe, getEntryCurrency, getEntryCurrency);
export const useKesPerUsd = () => useSyncExternalStore(subscribe, getKesPerUsd, getKesPerUsd);
/** True once a real rate (not the built-in estimate) has been read on this device. */
export const useRateIsLive = () => useSyncExternalStore(subscribe, () => live, () => live);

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
