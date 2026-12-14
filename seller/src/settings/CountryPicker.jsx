import { useId, useMemo, useState } from "react";
import { COUNTRIES, HOME_COUNTRY, countryName } from "@epicmkt/shared";
import styles from "./settings.module.css";

/** Pick countries from the list: type to narrow it, tick to add, each chosen one is a button that removes it. `only` limits the list. */
export default function CountryPicker({ legend, value, onChange, only = null, home = HOME_COUNTRY, disabled = false }) {
  const uid = useId();
  const [q, setQ] = useState("");
  const pool = useMemo(() => COUNTRIES.filter((c) => c.code !== home && (!only || only.includes(c.code))), [only, home]);
  const shown = pool.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = (code) => onChange(value.includes(code) ? value.filter((c) => c !== code) : [...value, code]);
  return (
    <fieldset className={styles.countries} disabled={disabled}>
      <legend className={styles.fieldLabel}>{legend}</legend>
      {value.length > 0 && (
        <ul className={styles.chosen} aria-label="Chosen countries">
          {value.map((code) => (
            <li key={code}><button type="button" className={styles.chosenBtn} onClick={() => toggle(code)} aria-label={`Remove ${countryName(code)}`}>{countryName(code)} <span aria-hidden="true">×</span></button></li>
          ))}
        </ul>
      )}
      <label className={styles.fieldLabel} htmlFor={`${uid}-q`}>Find a country</label>
      <input id={`${uid}-q`} className={styles.input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="For example South Africa" autoComplete="off" />
      <ul className={styles.countryList}>
        {shown.map((c) => (
          <li key={c.code}>
            <label className={styles.countryOption}>
              <input type="checkbox" checked={value.includes(c.code)} onChange={() => toggle(c.code)} />
              <span>{c.name}</span>
            </label>
          </li>
        ))}
        {shown.length === 0 && <li className={styles.rowHint}>No country matches.</li>}
      </ul>
    </fieldset>
  );
}
