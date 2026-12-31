import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateSnapshot } from "../api/flash/snapshot.js";
import { getSnapshot, isSynced, subscribe, syncServerTime } from "../lib/clock.js";
import { LIVE_CLOCK_MS, describeMs, endsInLabel, leftText, urgencyOf } from "../lib/flash.js";
import { invalidateFlash } from "../lib/flashSync.js";

const MINUTE = 60000;
const CLOCK_SYNC_MS = 5 * MINUTE;
const RETRY_MS = 2000;

export function useServerNow() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useCountdown(endsAtIso) {
  const now = useServerNow();
  const end = Date.parse(endsAtIso);
  return useMemo(() => describeMs(end - now), [end, now]);
}

export function useUrgency(endsAtIso) {
  const end = Date.parse(endsAtIso);
  return useSyncExternalStore(
    subscribe,
    () => urgencyOf(end - getSnapshot()),
    () => urgencyOf(end - getSnapshot())
  );
}

export function useCountdownLabel(endsAtIso) {
  const end = Date.parse(endsAtIso);
  const read = () => Math.ceil((end - getSnapshot()) / MINUTE);
  const minutes = useSyncExternalStore(subscribe, read, read);
  return useMemo(() => endsInLabel(minutes * MINUTE), [minutes]);
}

// "" while the live clock should run (the last hours), otherwise the time left in days and hours. Re-renders only when that changes.
export function useLeftText(endsAtIso) {
  const end = Date.parse(endsAtIso);
  const read = () => {
    const ms = end - getSnapshot();
    return ms > LIVE_CLOCK_MS ? leftText(ms) : "";
  };
  return useSyncExternalStore(subscribe, read, read);
}

export function useLiveSales(entries) {
  const queryClient = useQueryClient();
  const seen = useRef("");
  const read = () => {
    const now = getSnapshot();
    const waitForServer = !isSynced() && navigator.onLine !== false;
    const live = [];
    const reached = [];
    for (const entry of entries) {
      const over = Date.parse(entry.sale.endsAt) <= now;
      if (over) reached.push(entry.sale.id);
      if (!over || waitForServer) live.push(entry.sale.id);
    }
    return `${live.join("|")}#${reached.join("|")}`;
  };
  const key = useSyncExternalStore(subscribe, read, read);
  const [liveKey, reachedKey] = key.split("#");
  useEffect(() => {
    if (reachedKey === seen.current) return undefined;
    seen.current = reachedKey;
    if (!reachedKey) return undefined;
    const refresh = () => {
      invalidateSnapshot();
      invalidateFlash(queryClient);
    };
    refresh();
    const retry = window.setInterval(refresh, RETRY_MS);
    return () => {
      seen.current = "";
      window.clearInterval(retry);
    };
  }, [reachedKey, queryClient]);
  return useMemo(() => {
    const ids = new Set(liveKey ? liveKey.split("|") : []);
    return entries.filter((entry) => ids.has(entry.sale.id));
  }, [liveKey, entries]);
}

export function useServerClockSync() {
  useEffect(() => {
    // The flash-sales answer carries the server's time, so the first screen is right without this call. It was the last link in the
    // chain of requests that the first paint waited on; it now runs once the page has gone quiet.
    const first = typeof requestIdleCallback === "function" ? requestIdleCallback(() => syncServerTime(), { timeout: 2500 }) : window.setTimeout(syncServerTime, 1500);
    const sync = () => {
      if (document.visibilityState === "visible") syncServerTime();
    };
    const timer = window.setInterval(sync, CLOCK_SYNC_MS);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pageshow", sync);
    window.addEventListener("online", syncServerTime);
    return () => {
      if (typeof cancelIdleCallback === "function") cancelIdleCallback(first);
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("online", syncServerTime);
    };
  }, []);
}
