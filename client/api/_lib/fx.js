// The visitor's currency plus the exchange rates, for the edge functions that compare prices (/api/products, /api/browse).
//
// Rates are one small snapshot written by the fx-rates job and read through get_currency_rates(); cached here for 5 minutes, and the last good
// copy is kept if the database is slow. With no rates, or rates older than 72 hours (readRates + canConvert refuse them), a price in another
// currency cannot be compared: it is left out of a price filter and sorted last, never compared as if the numbers were in the same currency.
import { readRates } from "../../../shared/src/money/index.js";
import { cached } from "./redis.js";
import { rpc } from "./supabase.js";

export async function fxFor(currency) {
  let rates = null;
  try {
    const { data } = await cached("fx:rates:v1", { freshMs: 5 * 60_000, staleMs: 72 * 3_600_000 }, () => rpc("get_currency_rates", {}, { timeoutMs: 6_000 }));
    rates = readRates(data);
  } catch (error) {
    console.warn(`[fx] exchange rates unavailable (${error?.message ?? error}); other-currency prices are left out of price filters`);
  }
  return { currency, rates, now: Date.now };
}
