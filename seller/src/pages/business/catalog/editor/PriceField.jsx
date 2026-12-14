import { useState } from "react";
import { entryToKes, kesToEntry, moneyIn, otherCurrencyNote } from "@epicmkt/shared";
import { PRICE_CURRENCIES, setEntryCurrency, useEntryCurrency, useKesPerUsd, useRateIsLive } from "../../../../lib/priceEntry.js";
import { Field } from "./parts.jsx";
import styles from "./editor.module.css";

/**
 * A price box that can be typed in shillings or in dollars (the seller's choice, set with PriceCurrencySwitch).
 * `value` and `onValue` are always SHILLING text, which is what is stored: a dollar amount is converted once as it is typed.
 * Under the box: what the price is in the other currency.
 */
export default function PriceField({ label, value, onValue, hint, optional = false, ...rest }) {
  const entry = useEntryCurrency();
  const rate = useKesPerUsd();
  const [draft, setDraft] = useState(null);
  const shown = entry === "USD" ? (draft ?? kesToEntry(value, "USD", rate)) : value;
  const note = otherCurrencyNote(value, entry, rate);
  const change = (e) => {
    const text = e.target.value;
    if (entry === "USD") {
      setDraft(text);
      onValue(entryToKes(text, "USD", rate));
    } else {
      onValue(text);
    }
  };
  const full = [hint, note].filter(Boolean).join(" ");
  return <Field {...rest} label={`${label} (${entry}${optional ? ", optional" : ""})`} value={shown} onChange={change} onBlur={() => setDraft(null)} hint={full || undefined} />;
}

/** "Type prices in: KES | USD", with the rate in use. Shown once above the price boxes. */
export function PriceCurrencySwitch() {
  const entry = useEntryCurrency();
  const rate = useKesPerUsd();
  const live = useRateIsLive();
  return (
    <div className={styles.currencySwitch} role="group" aria-label="Currency for typing prices">
      <span>Type prices in</span>
      {PRICE_CURRENCIES.map((code) => (
        <button key={code} type="button" className={code === entry ? styles.currencyOn : styles.currencyOff} aria-pressed={code === entry} onClick={() => setEntryCurrency(code)}>{code}</button>
      ))}
      <span className={styles.rateNote}>
        {moneyIn(rate, "KES", rate).replace("KES ", "1 USD = KES ")}{live ? "" : " (estimate)"}. Prices are saved in shillings, to the cent.
      </span>
    </div>
  );
}
