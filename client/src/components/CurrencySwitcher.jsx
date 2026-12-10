import { useEffect, useId, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronDown, faCoins } from "@fortawesome/free-solid-svg-icons";
import { CURRENCIES, SUPPORTED_CURRENCIES, labelOf } from "@epicmkt/shared";
import { useCurrencyStore } from "../stores/currency.js";
import styles from "./CurrencySwitcher.module.css";

// Always on the page, as a small chip (beside Saved on a wide screen, in the location strip on a phone): the currency can be seen and changed from any page in one tap. Prices in a
// shop's own currency are exact; prices in another currency are estimates (marked with ≈), and the seller's own price is always
// shown too, so a wrong guess about the visitor can never make a price wrong.
export default function CurrencySwitcher({ compact = false }) {
  const currency = useCurrencyStore((s) => s.currency);
  const source = useCurrencyStore((s) => s.source);
  const choose = useCurrencyStore((s) => s.choose);
  const legacy = useCurrencyStore((s) => s.legacy);
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const onDown = (e) => !rootRef.current?.contains(e.target) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  if (legacy) return null;
  return (
    <div ref={rootRef} className={`${styles.root} ${compact ? styles.compact : ""}`}>
      <button type="button" className={styles.btn} aria-haspopup="true" aria-expanded={open} aria-controls={id} aria-label={`Currency: ${CURRENCIES[currency].name}. Change`} data-testid="currency-button" onClick={() => setOpen((v) => !v)}>
        {compact && <FontAwesomeIcon icon={faCoins} className={styles.coin} aria-hidden="true" />}
        <span className={styles.code}>{labelOf(currency)}</span>
        <FontAwesomeIcon icon={faChevronDown} className={styles.chev} aria-hidden="true" />
      </button>
      {open && (
        <div id={id} className={styles.menu} role="group" aria-label="Show prices in">
          <p className={styles.title}>Show prices in</p>
          {SUPPORTED_CURRENCIES.map((code) => (
            <button
              key={code}
              type="button"
              className={styles.option}
              aria-pressed={code === currency}
              data-testid={`currency-${code}`}
              onClick={() => {
                choose(code);
                setOpen(false);
              }}
            >
              <span className={styles.optCode}>{labelOf(code)}</span>
              <span className={styles.optName}>{CURRENCIES[code].name} ({code})</span>
            </button>
          ))}
          <p className={styles.note}>
            {source === "saved" ? "Your choice is remembered on this device." : "We picked this from your language or connection. Choose one to keep it."} Every price on the site is shown in this currency; prices from shops in another currency are converted (≈).
          </p>
        </div>
      )}
    </div>
  );
}

// The same choice as a plain list, for the menu: on a phone the menu is where a visitor looks for settings (the header is kept for the shop, the
// location and the menu itself), so the currency is offered there too.
export function CurrencyOptions({ className = "" }) {
  const currency = useCurrencyStore((s) => s.currency);
  const choose = useCurrencyStore((s) => s.choose);
  if (useCurrencyStore((s) => s.legacy)) return null;
  return (
    <section className={`${styles.menuGroup} ${className}`} aria-labelledby="menu-currency">
      <h2 id="menu-currency" className={styles.menuTitle}>Currency</h2>
      <div className={styles.menuRow} role="group" aria-label="Show prices in">
        {SUPPORTED_CURRENCIES.map((code) => (
          <button key={code} type="button" className={styles.menuOption} aria-pressed={code === currency} data-testid={`menu-currency-${code}`} onClick={() => choose(code)}>
            <span className={styles.optCode}>{labelOf(code)}</span>
            <span>{CURRENCIES[code].name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
