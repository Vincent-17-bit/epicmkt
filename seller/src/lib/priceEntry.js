import { useEffect, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { CURRENCIES, getKesPerUsd, isCurrency, setDisplayCurrency, setKesPerUsd, setStoredCurrency, subscribeCurrency } from "@epicmkt/shared";
import * as api from "../api/index.js";

// A shop prices in KES or in USD, and its amounts are stored in that currency. This is the seller site's one place that knows which.
// The shop's currency also becomes the stored and display currency of formatKes, so every amount on the seller site reads as stored.
const KEY = "epicmkt.seller.shopCurrency";
const VIEW_KEY = "epicmkt.seller.viewCurrency";
const RATE_KEY = "epicmkt.seller.kesPerUsd";
const FRESH_MS = 6 * 60 * 60 * 1000;

let shop = "KES";
let view = null; // the currency the seller chose to read prices in; null follows the shop. Display only: nothing saved depends on it.
let live = false;
const listeners = new Set();
const tell = () => listeners.forEach((fn) => fn());

export const applyShopCurrency = (code) => {
  if (!isCurrency(code)) return shop;
  setStoredCurrency(code);
  setDisplayCurrency(view ?? code);
  if (code !== shop) {
    shop = code;
    tell();
  }
  try {
    localStorage.setItem(KEY, code);
  } catch {
    /* kept for this visit only */
  }
  return shop;
};

try {
  const savedView = localStorage.getItem(VIEW_KEY);
  if (isCurrency(savedView)) view = savedView;
  const saved = localStorage.getItem(KEY);
  if (isCurrency(saved)) applyShopCurrency(saved);
  const rate = JSON.parse(localStorage.getItem(RATE_KEY) ?? "null");
  if (Number.isFinite(rate?.kesPerUsd) && rate.kesPerUsd > 0) {
    setKesPerUsd(rate.kesPerUsd);
    live = true;
  }
} catch {
  /* private mode: the defaults apply */
}

export const PRICE_CURRENCIES = CURRENCIES;
export const getShopCurrency = () => shop;
/** The currency prices are read in on this dashboard: the seller's choice, or the shop's own currency until they choose. */
export const getViewCurrency = () => view ?? shop;
export const isConvertedView = () => getViewCurrency() !== shop;

/** Read prices in KES or USD. Display only: what is typed and saved stays in the shop's currency. Null goes back to following the shop. */
export function setViewCurrency(code) {
  const next = isCurrency(code) ? code : null;
  if (next === view) return getViewCurrency();
  view = next;
  setDisplayCurrency(view ?? shop);
  try {
    if (view) localStorage.setItem(VIEW_KEY, view);
    else localStorage.removeItem(VIEW_KEY);
  } catch {
    /* kept for this visit only */
  }
  tell();
  return getViewCurrency();
}
export const shopCurrency = getShopCurrency;

const subscribe = (fn) => {
  listeners.add(fn);
  const off = subscribeCurrency(fn);
  return () => {
    listeners.delete(fn);
    off();
  };
};

export const useShopCurrency = () => useSyncExternalStore(subscribe, getShopCurrency, getShopCurrency);
export const useViewCurrency = () => useSyncExternalStore(subscribe, getViewCurrency, getViewCurrency);
export const useKesPerUsd = () => useSyncExternalStore(subscribe, getKesPerUsd, getKesPerUsd);
/** True once a real rate (not the built-in estimate) has been read on this device. */
export const useRateIsLive = () => useSyncExternalStore(subscribe, () => live, () => live);

export const SHOP_CURRENCY_KEY = ["shop-currency"];
/** Reads the shop's currency once signed in and applies it. Mounted once, in the signed-in layout. */
export function useShopCurrencySync() {
  const { data } = useQuery({ queryKey: SHOP_CURRENCY_KEY, queryFn: api.getCurrency, retry: false, staleTime: 60_000 });
  useEffect(() => {
    if (isCurrency(data)) applyShopCurrency(data);
  }, [data]);
}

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

/** Fetches the rate once the browser is idle, so it never competes with a page's first paint. Returns a cancel function. */
export function refreshRateWhenIdle(target = globalThis) {
  if (typeof target.requestIdleCallback === "function") {
    const id = target.requestIdleCallback(() => refreshRate(), { timeout: 5000 });
    return () => target.cancelIdleCallback?.(id);
  }
  const id = setTimeout(() => refreshRate(), 2000);
  return () => clearTimeout(id);
}
