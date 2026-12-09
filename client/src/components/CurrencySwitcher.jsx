import { useEffect, useId, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronDown } from "@fortawesome/free-solid-svg-icons";
import { CURRENCIES, SUPPORTED_CURRENCIES } from "@epicmkt/shared";
import { useCurrencyStore } from "../stores/currency.js";
import styles from "./CurrencySwitcher.module.css";

// Always in the header, like the location button: the currency can be seen and changed from any page in one tap. Prices in a
// shop's own currency are exact; prices in another currency are estimates (marked with ≈), and the seller's own price is always
// shown too, so a wrong guess about the visitor can never make a price wrong.
export default function CurrencySwitcher() {
  const currency = useCurrencyStore((s) => s.currency);
  const source = useCurrencyStore((s) => s.source);
  const choose = useCurrencyStore((s) => s.choose);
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

  return (
    <div ref={rootRef} className={styles.root}>
      <button type="button" className={styles.btn} aria-haspopup="true" aria-expanded={open} aria-controls={id} aria-label={`Currency: ${CURRENCIES[currency].name}. Change`} data-testid="currency-button" onClick={() => setOpen((v) => !v)}>
        <span className={styles.code}>{currency}</span>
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
              <span className={styles.optCode}>{code}</span>
              <span className={styles.optName}>{CURRENCIES[code].name}</span>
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
