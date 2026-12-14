import { useEffect, useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@epicmkt/ui";
import { SHIPPING_LIMITS, checkShipping, countryName, homeCountryOf } from "@epicmkt/shared";
import * as api from "../api/index.js";
import { errorText } from "../lib/errors.js";
import { showToast } from "../state/toast.js";
import CountryPicker from "./CountryPicker.jsx";
import { Row, Section, Switch } from "./controls.jsx";
import styles from "./settings.module.css";

const KEY = ["shipping"];
const EMPTY = { ships: false, countries: [], note: "" };

/** The line a buyer reads: the countries, or that there is no overseas shipment. */
export function overseasPreview(v) {
  if (!v.ships || v.countries.length === 0) return "No overseas shipment.";
  return `Overseas shipment: ${v.countries.map(countryName).join(", ")}.${v.note.trim() ? ` ${v.note.trim()}` : ""}`;
}

export default function ShopOverseas() {
  const qc = useQueryClient();
  const uid = useId();
  const q = useQuery({ queryKey: KEY, queryFn: api.getShipping, staleTime: 30000 });
  const saved = q.data ?? EMPTY;
  const [value, setValue] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { setValue({ ...EMPTY, ...saved }); setError(null); }, [q.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const home = homeCountryOf(saved);
  if (q.isPending) return null;

  const changed = JSON.stringify(value) !== JSON.stringify({ ...EMPTY, ...saved });
  const save = async () => {
    const errors = checkShipping(value);
    if (errors.length) { setError(errorText({ code: errors[0] })); return; }
    setBusy(true); setError(null);
    try {
      await api.setShipping({ ships: value.ships, countries: value.countries, note: value.note.trim() || null });
      await Promise.all([qc.invalidateQueries({ queryKey: KEY }), qc.invalidateQueries({ queryKey: ["shop-preview"] })]);
      showToast("Overseas shipment saved");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section id="overseas" title="Overseas shipment">
      <Row label="I ship overseas" hint={`Off means buyers read No overseas shipment. Each item can still be marked ${countryName(home)} only.`}>
        <Switch checked={value.ships} onChange={(on) => setValue((v) => ({ ...v, ships: on }))} label="I ship overseas" disabled={busy} />
      </Row>
      {value.ships && (
        <>
          <CountryPicker legend="Countries you ship to" home={home} value={value.countries} onChange={(countries) => setValue((v) => ({ ...v, countries }))} disabled={busy} />
          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor={`${uid}-note`}>Note for buyers</label>
            <input id={`${uid}-note`} className={styles.input} value={value.note} maxLength={SHIPPING_LIMITS.noteMax} onChange={(e) => setValue((v) => ({ ...v, note: e.target.value }))} placeholder="For example Courier, 5 to 10 days, buyer pays customs" disabled={busy} />
          </div>
        </>
      )}
      <div className={styles.preview}>
        <strong>What buyers will read</strong>
        <span role="status" data-testid="overseas-preview">{overseasPreview(value)}</span>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.actions}>
        <Button size="sm" onClick={save} disabled={!changed || busy}>{busy ? "Saving…" : "Save overseas shipment"}</Button>
        {changed && !busy && <button type="button" className={styles.linkBtn} onClick={() => { setValue({ ...EMPTY, ...saved }); setError(null); }}>Undo changes</button>}
      </div>
    </Section>
  );
}
