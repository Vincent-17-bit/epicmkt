import { CURRENCIES, labelOf } from "@epicmkt/shared";
import { useCurrencyStore } from "../stores/currency.js";
import styles from "./CurrencyHint.module.css";

// Shown only when the currency was GUESSED (language or connection, never a choice) and the guess is not the home currency. That is
// exactly the VPN case: a shopper in Kenya whose connection says another country. One tap puts it right, and the answer sticks.
export default function CurrencyHint() {
  const { currency, source, hintDismissed, choose, dismissHint } = useCurrencyStore();
  if (source === "saved" || source === "default" || currency === "KES" || hintDismissed) return null;
  return (
    <div className={styles.bar} role="status" data-testid="currency-hint">
      <span className={styles.text}>
        Showing prices in {CURRENCIES[currency].name}s ({labelOf(currency)}), picked from your connection. Every price on the site is shown in it; converted prices are marked ≈.
      </span>
      <span className={styles.actions}>
        <button type="button" className={styles.primary} onClick={() => choose("KES")}>
          Use KES
        </button>
        <button type="button" className={styles.quiet} onClick={() => choose(currency)}>
          Keep {labelOf(currency)}
        </button>
        <button type="button" className={styles.quiet} onClick={dismissHint} aria-label="Dismiss">
          Dismiss
        </button>
      </span>
    </div>
  );
}
