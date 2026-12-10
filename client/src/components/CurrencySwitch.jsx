import { CURRENCIES } from "@epicmkt/shared";
import { useCurrencyStore } from "../stores/currency.js";
import { t } from "../i18n/index.js";
import styles from "./CurrencySwitch.module.css";

export default function CurrencySwitch({ className = "" }) {
  const code = useCurrencyStore((s) => s.code);
  const setCode = useCurrencyStore((s) => s.setCode);
  return (
    <div role="group" aria-label={t("footer.currency.label")} className={`${styles.row} ${className}`}>
      <span className={styles.label}>{t("footer.currency.label")}</span>
      <div className={styles.group}>
        {CURRENCIES.map((c) => (
          <button key={c} type="button" aria-pressed={code === c} className={styles.option} onClick={() => setCode(c)}>
            {c}
          </button>
        ))}
      </div>
      {code !== "KES" && (
        <p className={styles.note}>
          {t("footer.currency.note")}{" "}
          <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer">
            {t("footer.currency.credit")}
          </a>
        </p>
      )}
    </div>
  );
}
