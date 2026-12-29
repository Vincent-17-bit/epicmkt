const KEY = "epicmkt.recent.v1";
const MAX = 24;
const listeners = new Set();

export function getViewed() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list.filter((id) => typeof id === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function addViewed(itemId) {
  if (typeof itemId !== "string" || !itemId) return;
  try {
    localStorage.setItem(KEY, JSON.stringify([itemId, ...getViewed().filter((id) => id !== itemId)].slice(0, MAX)));
  } catch {
    return;
  }
  listeners.forEach((fn) => fn());
}

export function clearViewed() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    return;
  }
  listeners.forEach((fn) => fn());
}

export function subscribeViewed(fn) {
  listeners.add(fn);
  const onStorage = (event) => {
    if (event.key === KEY || event.key === null) fn();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}
