import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCoins } from "@fortawesome/free-solid-svg-icons";
import { moneyIn } from "@epicmkt/shared";
import { PRICE_CURRENCIES, setEntryCurrency, useEntryCurrency, useKesPerUsd, useRateIsLive } from "../lib/priceEntry.js";
import styles from "./CurrencyChip.module.css";

// The dashboard's currency, one choice for every page: typing a price, and every price shown. Always in the header.
export default function CurrencyChip() {
  const entry = useEntryCurrency();
  const rate = useKesPerUsd();
  const live = useRateIsLive();
  const title = `${moneyIn(rate, "KES", rate).replace("KES ", "1 USD = KES ")}${live ? "" : " (estimate: today's rate could not be read)"}. Prices are always saved in shillings.`;
  return (
    <div className={styles.chip} role="group" aria-label="Dashboard currency" title={title} data-testid="currency-chip">
      <FontAwesomeIcon icon={faCoins} className={styles.coin} aria-hidden="true" />
      {PRICE_CURRENCIES.map((code) => (
        <button key={code} type="button" className={code === entry ? styles.on : styles.off} aria-pressed={code === entry} onClick={() => setEntryCurrency(code)}>
          {code === "USD" ? "$" : "KES"}
          <span className="sr-only">{code === "USD" ? " US dollars" : ""}</span>
        </button>
      ))}
    </div>
  );
}
