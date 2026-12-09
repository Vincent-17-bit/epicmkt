// Exchange rates for showing a price in another currency, and the connection hint for which currency to start with.
//
// Live: the rates come from one small snapshot (RPC get_currency_rates), written by a scheduled job, so every visitor reads the same
// numbers and nothing here calls an outside provider from the browser. Mock (no Supabase): a fixed fixture, so the app works offline.
// Either way the answer goes through readRates(), and a snapshot that is too old is ignored by the display code.
import { readRates } from "@epicmkt/shared";
import { isLive } from "./flash/mode.js";

// Fixture rate for the in-memory backend and tests. Not a market rate.
const MOCK = () => ({ base: "USD", rates: { USD: 1, KES: 129.2 }, fetchedAt: new Date().toISOString(), source: "mock" });

export async function getCurrencyRates() {
  if (!isLive()) return readRates(MOCK());
  const { loadSupabase } = await import("./applications/lazySupabase.js");
  const supabase = await loadSupabase();
  const { data, error } = await supabase.rpc("get_currency_rates");
  if (error) throw Object.assign(new Error(error.message || "rates_failed"), { code: error.code ?? null });
  return readRates(data);
}

/** The country the connection appears to be in (two letters) or null. Any failure is "unknown": the hint is optional. */
export async function getConnectionCountry() {
  try {
    const res = await fetch("/api/geo", { cache: "no-store", signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    const body = await res.json();
    return typeof body?.country === "string" && /^[A-Z]{2}$/.test(body.country) ? body.country : null;
  } catch {
    return null;
  }
}
