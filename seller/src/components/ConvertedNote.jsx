import { moneyIn } from "@epicmkt/shared";
import { setViewCurrency, useKesPerUsd, useRateIsLive, useShopCurrency, useViewCurrency } from "../lib/priceEntry.js";
import styles from "./CurrencyChip.module.css";

/** Shown only while prices are read in a currency other than the shop's: says so, at what rate, and how to go back. */
export default function ConvertedNote() {
  const view = useViewCurrency();
  const shop = useShopCurrency();
  const rate = useKesPerUsd();
  const live = useRateIsLive();
  if (view === shop) return null;
  return (
    <p className={styles.note} role="status" data-testid="converted-note">
      Showing prices in {view}, converted from your {shop} prices at {moneyIn(rate, "KES").replace("KES ", "1 USD = KES ")}
      {live ? "" : " (an estimate: today's rate could not be read)"}. Nothing you save changes. Boxes you type in stay in {shop}.{" "}
      <button type="button" className={styles.back} onClick={() => setViewCurrency(null)}>Back to {shop}</button>
    </p>
  );
}
