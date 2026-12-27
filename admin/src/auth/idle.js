// Idle timeout. Warn first, then sign out. Pure so it can be tested without timers.
export const IDLE_NOTICE_KEY = "admin-idle-notice";
export const IDLE_NOTICE = "You were signed out after 15 minutes without activity.";
export const IDLE_WARN_MS = 13 * 60_000;
export const IDLE_LIMIT_MS = 15 * 60_000;

export function idleState(now, lastActive, { warnMs = IDLE_WARN_MS, limitMs = IDLE_LIMIT_MS } = {}) {
  const idle = Math.max(0, now - lastActive);
  if (idle >= limitMs) return { phase: "expired", secondsLeft: 0 };
  if (idle >= warnMs) return { phase: "warning", secondsLeft: Math.ceil((limitMs - idle) / 1000) };
  return { phase: "active", secondsLeft: Math.ceil((limitMs - idle) / 1000) };
}

// When the admin last did something, kept in the browser so that closing it does not restart the 15 minutes and
// every open tab counts as the same person. Storage can be blocked (private windows): then each tab times itself.
export const ACTIVITY_KEY = "epicmkt-admin-last-active";

export function readLastActive(store = globalThis.localStorage) {
  try {
    const value = Number(store.getItem(ACTIVITY_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function writeLastActive(now, store = globalThis.localStorage) {
  try {
    store.setItem(ACTIVITY_KEY, String(now));
  } catch {
    /* blocked storage: the in-tab timer still works */
  }
}

export function sessionWentStale(now, store = globalThis.localStorage) {
  const last = readLastActive(store);
  return last !== null && now - last >= IDLE_LIMIT_MS;
}
