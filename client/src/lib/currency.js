import { isCurrency, setDisplayCurrency, setKesPerUsd } from "@epicmkt/shared";

const KEY = "epicmkt.currency";

export const readCurrency = () => {
  try {
    const saved = localStorage.getItem(KEY);
    return isCurrency(saved) ? saved : "KES";
  } catch {
    return "KES";
  }
};

export const saveCurrency = (code) => {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    /* private mode: the choice lasts until the page closes */
  }
};

const RATE_KEY = "epicmkt.kesPerUsd";
const FRESH_MS = 6 * 60 * 60 * 1000;

const readRate = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(RATE_KEY) ?? "null");
    return Number.isFinite(raw?.kesPerUsd) && raw.kesPerUsd > 0 && Number.isFinite(raw.at) ? raw : null;
  } catch {
    return null;
  }
};

// Applied once at start, before anything draws: the buyer's last choice, and the last rate this device saw
// (or the one the build was given) until a fresh one arrives.
export function initCurrency() {
  setKesPerUsd(import.meta.env?.VITE_KES_PER_USD);
  setKesPerUsd(readRate()?.kesPerUsd);
  setDisplayCurrency(readCurrency());
}

// Today's rate from /api/rate, at most once every few hours per device. A failure keeps whatever rate is already in use.
export async function refreshRate({ fetcher = fetch, now = Date.now() } = {}) {
  const saved = readRate();
  if (saved && now - saved.at < FRESH_MS) return saved.kesPerUsd;
  try {
    const res = await fetcher("/api/rate", { headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    const body = await res.json();
    if (!Number.isFinite(body?.kesPerUsd) || body.kesPerUsd <= 0) return null;
    setKesPerUsd(body.kesPerUsd);
    try {
      localStorage.setItem(RATE_KEY, JSON.stringify({ kesPerUsd: body.kesPerUsd, at: now }));
    } catch {
      /* private mode: refetched next visit */
    }
    return body.kesPerUsd;
  } catch {
    return null;
  }
}
