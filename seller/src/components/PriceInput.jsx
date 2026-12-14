import { useState } from "react";
import { entryToKes, kesToEntry } from "@epicmkt/shared";
import { useEntryCurrency, useKesPerUsd } from "../lib/priceEntry.js";

/**
 * A plain price <input> that follows the dashboard currency. `value` and `onValue` are always SHILLING text (what is stored); when the
 * seller types in dollars the box shows dollars and the amount is converted once, as it is typed. Everything else is passed to <input>.
 */
// A difference ("-1000") can be negative: the sign is kept and only the amount is converted.
const withSign = (fn, text) => {
  const m = /^([+-]?)(.*)$/.exec(String(text ?? ""));
  return m[1] + fn(m[2]);
};

export default function PriceInput({ value, onValue, signed = false, ...rest }) {
  const entry = useEntryCurrency();
  const rate = useKesPerUsd();
  const [draft, setDraft] = useState(null);
  const shown = entry === "USD" ? (draft ?? (signed ? withSign((t) => kesToEntry(t, "USD", rate), value) : kesToEntry(value, "USD", rate))) : (value ?? "");
  const change = (e) => {
    const text = e.target.value;
    if (entry === "USD") {
      setDraft(text);
      onValue(signed ? withSign((t) => entryToKes(t, "USD", rate), text) : entryToKes(text, "USD", rate));
    } else onValue(text);
  };
  const { onBlur, type: _type, ...other } = rest;
  return <input {...other} type="text" inputMode="decimal" value={shown} onChange={change} onBlur={(e) => { setDraft(null); onBlur?.(e); }} />;
}
