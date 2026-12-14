import { useState } from "react";
import { moneyIn, otherCurrencyNote } from "@epicmkt/shared";
import * as api from "../../../../api/index.js";
import { errorText } from "../../../../lib/errors.js";
import { PRICE_CURRENCIES, applyShopCurrency, useKesPerUsd, useRateIsLive, useShopCurrency } from "../../../../lib/priceEntry.js";
import { Field } from "./parts.jsx";
import styles from "./editor.module.css";

/**
 * A price box. The amount is typed and stored in the shop's own currency (KES or USD), cents included.
 * Under the box: what it comes to in the other currency, at the current rate. That is only a readout.
 */
export default function PriceField({ label, value, onValue, hint, optional = false, ...rest }) {
  const currency = useShopCurrency();
  const rate = useKesPerUsd();
  const note = otherCurrencyNote(value, currency, rate);
  const full = [hint, note].filter(Boolean).join(" ");
  return <Field {...rest} label={`${label} (${currency}${optional ? ", optional" : ""})`} value={value} onChange={(e) => onValue(e.target.value)} hint={full || undefined} />;
}

/** "Prices are in KES | USD": the shop's pricing currency, with the rate used for the readouts. It cannot change once prices are saved. */
export function PriceCurrencySwitch() {
  const currency = useShopCurrency();
  const rate = useKesPerUsd();
  const live = useRateIsLive();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const choose = async (code) => {
    if (code === currency || busy) return;
    setBusy(true);
    setError("");
    try {
      applyShopCurrency(await api.setCurrency(code));
    } catch (e) {
      setError(errorText(e, "Could not change the currency."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={styles.currencySwitch} role="group" aria-label="Currency for this shop's prices">
      <span>Prices are in</span>
      {PRICE_CURRENCIES.map((code) => (
        <button key={code} type="button" className={code === currency ? styles.currencyOn : styles.currencyOff} aria-pressed={code === currency} disabled={busy} onClick={() => choose(code)}>{code}</button>
      ))}
      <span className={styles.rateNote}>
        Amounts are saved in {currency}, exactly as typed. Visitors can switch between KES and USD; the other currency is worked out at {moneyIn(rate, "KES").replace("KES ", "1 USD = KES ")}{live ? "" : " (estimate)"}.
      </span>
      {error ? <span className={styles.rateNote} role="alert">{error}</span> : null}
    </div>
  );
}
