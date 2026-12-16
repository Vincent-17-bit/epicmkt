import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCoins } from "@fortawesome/free-solid-svg-icons";
import { moneyIn } from "@epicmkt/shared";
import { PRICE_CURRENCIES, setViewCurrency, useKesPerUsd, useRateIsLive, useShopCurrency, useViewCurrency } from "../lib/priceEntry.js";
import styles from "./CurrencyChip.module.css";

/** Something on the page the seller has typed but not saved (the item editor and the price table mark themselves with data-dirty). */
export const hasUnsavedWork = () => typeof document !== "undefined" && document.querySelector("[data-dirty]") !== null;

// The dashboard's reading currency, always in the header. It changes how every price is SHOWN. Typed and saved prices stay in the
// shop's own currency, so switching never changes what a customer pays.
export default function CurrencyChip() {
  const view = useViewCurrency();
  const shop = useShopCurrency();
  const rate = useKesPerUsd();
  const live = useRateIsLive();
  const [blocked, setBlocked] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const choose = (code) => {
    if (code === view) return;
    // Changing it redraws the page, which would drop a half-typed price or item. Ask for a save first.
    if (hasUnsavedWork()) {
      setBlocked(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setBlocked(false), 5000);
      return;
    }
    setBlocked(false);
    setViewCurrency(code);
  };

  const title = `${moneyIn(rate, "KES").replace("KES ", "1 USD = KES ")}${live ? "" : " (estimate: today's rate could not be read)"}. Your prices are saved in ${shop}; this only changes how they are shown.`;
  return (
    <div className={styles.wrap}>
      <div className={styles.chip} role="group" aria-label="Show prices in" title={title} data-testid="currency-chip">
        <FontAwesomeIcon icon={faCoins} className={styles.coin} aria-hidden="true" />
        {PRICE_CURRENCIES.map((code) => (
          <button key={code} type="button" className={code === view ? styles.on : styles.off} aria-pressed={code === view} onClick={() => choose(code)}>
            {code === "USD" ? "$" : "KES"}
            {code === "USD" && <span className="sr-only"> US dollars</span>}
          </button>
        ))}
      </div>
      {blocked && <p className={styles.blocked} role="status" data-testid="currency-blocked">Save or discard your changes first, then switch.</p>}
    </div>
  );
}
