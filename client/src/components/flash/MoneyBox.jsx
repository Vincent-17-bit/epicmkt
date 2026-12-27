import { useEffect, useState } from "react";
import { cleanAmount, enteredKes, shownAmount, useShownCurrency } from "../../lib/priceUnits.js";

/**
 * A price box that takes what the shopper types in their display currency and reports shillings.
 * `value` is shillings ("" for none); `onKes(text)` gets shillings as text ("" when cleared).
 */
export default function MoneyBox({ value, onKes, onCommit, wholeKes = false, ...rest }) {
  const code = useShownCurrency();
  const [text, setText] = useState(() => shownAmount(value, code));
  // Redraw when the value or the currency changes from outside, but never rewrite what is being typed ("7." stays "7.").
  useEffect(() => {
    setText((t) => (enteredKes(t, code) === (value === null || value === undefined ? "" : String(value)) ? t : shownAmount(value, code)));
  }, [value, code]);
  useEffect(() => setText(shownAmount(value, code)), [code]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <input
      {...rest}
      type="text"
      inputMode={code === "USD" ? "decimal" : "numeric"}
      value={text}
      onChange={(e) => {
        const next = cleanAmount(e.target.value, code);
        setText(next);
        const kes = enteredKes(next, code);
        onKes(wholeKes && kes !== "" ? String(Math.round(Number(kes))) : kes);
      }}
      onBlur={(e) => onCommit?.(e)}
    />
  );
}
