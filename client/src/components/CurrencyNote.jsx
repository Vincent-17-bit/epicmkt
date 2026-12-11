import { useCurrencyStore } from "../stores/currency.js";
import { t } from "../i18n/index.js";
import styles from "./CurrencyNote.module.css";

// Shown only while prices are converted: what the numbers mean, and the rate provider's required credit.
export default function CurrencyNote() {
  const code = useCurrencyStore((s) => s.code);
  if (code === "KES") return null;
  return (
    <p className={styles.note}>
      {t("footer.currency.note")}{" "}
      <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer">
        {t("footer.currency.credit")}
      </a>
    </p>
  );
}
