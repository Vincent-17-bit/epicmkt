import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRightArrowLeft } from "@fortawesome/free-solid-svg-icons";
import { CURRENCIES } from "@epicmkt/shared";
import { useCurrencyStore } from "../../stores/currency.js";
import { showToast } from "../../stores/toast.js";
import styles from "./CurrencyButton.module.css";

// Always in the header: shows the currency prices are in, and one tap changes it to the next one.
export default function CurrencyButton() {
  const code = useCurrencyStore((s) => s.code);
  const setCode = useCurrencyStore((s) => s.setCode);
  const next = CURRENCIES[(CURRENCIES.indexOf(code) + 1) % CURRENCIES.length];

  return (
    <button type="button" className={styles.btn} data-set={code !== "KES"} aria-label={`Prices in ${code}. Switch to ${next}`} onClick={() => {
        setCode(next);
        showToast(`Prices are now shown in ${next}`, { duration: 2800 });
      }}>
      <span>{code}</span>
      <FontAwesomeIcon icon={faArrowRightArrowLeft} className={styles.icon} aria-hidden="true" />
    </button>
  );
}
