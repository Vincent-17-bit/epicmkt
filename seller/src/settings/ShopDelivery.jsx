import { useEffect, useId, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@epicmkt/ui";
import { DELIVERY_LIMITS, checkDeliveryBands, checkDeliverySetting, deliveryInfo, formatKes } from "@epicmkt/shared";
import * as api from "../api/index.js";
import { errorText } from "../lib/errors.js";
import { FACTS_KEY, useBusinessFacts } from "../lib/useBusinessFacts.js";
import { usePlanFeatures } from "../lib/usePlanFeatures.js";
import { showToast } from "../state/toast.js";
import { Row, Section, Switch } from "./controls.jsx";
import styles from "./settings.module.css";

const FIELD_TEXT = {
  invalid_fee: "Enter the fee as a number of shillings, zero or more.",
  invalid_radius: "Enter the distance in kilometres, more than zero.",
  invalid_min_order: "Enter the minimum order as a number of shillings, zero or more.",
  invalid_area: `Keep the area under ${DELIVERY_LIMITS.areaMax} characters.`,
  invalid_notes: `Keep the notes under ${DELIVERY_LIMITS.notesMax} characters.`,
  bands_not_ascending: "Each distance must be further than the one before it.",
  invalid_bands: `Use up to ${DELIVERY_LIMITS.bandsMax} distance steps.`
};
const BANDS_KEY = ["delivery-bands"];

const asText = (v) => (v === null || v === undefined ? "" : String(v));
const fromBands = (list) => (list ?? []).map((b) => ({ upToKm: asText(b.upToKm), fee: asText(b.fee) }));
const fromFacts = (f, bands = []) => ({ byDistance: bands.length > 0, bands: fromBands(bands), offers: f?.delivers === true, fee: asText(f?.delivery_fee), radiusKm: asText(f?.delivery_radius_km), area: asText(f?.delivery_area), minOrder: asText(f?.delivery_min_order), notes: asText(f?.delivery_notes) });

/** The line a buyer reads, from the same reader the item page uses, so the preview cannot drift from the page. */
export function previewLine(value, shopArea) {
  const info = deliveryInfo({ delivery: { offers: value.offers, fee: value.fee === "" ? null : Number(value.fee), radiusKm: value.radiusKm === "" ? null : Number(value.radiusKm), area: value.area || null, bands: value.byDistance ? value.bands.map((b) => ({ upToKm: b.upToKm === "" ? null : Number(b.upToKm), fee: b.fee === "" ? null : Number(b.fee) })) : [], minOrder: value.minOrder === "" ? null : Number(value.minOrder), notes: value.notes || null } });
  if (!info.offers) return shopArea ? `No delivery. Pick up from the shop, ${shopArea}.` : "No delivery. Buyers pick up from the shop.";
  if (info.bands?.length) {
    const steps = info.bands.map((b) => `${b.fee === 0 ? "free" : formatKes(b.fee)} up to ${b.upToKm} km`).join(", ");
    return `Delivery ${steps}${info.area ? ` (${info.area})` : ""}${info.minOrder != null && info.minOrder > 0 ? `, minimum order ${formatKes(info.minOrder)}` : ""}.`;
  }
  const parts = [info.fee === 0 ? "Free delivery" : info.fee != null ? `Delivery from ${formatKes(info.fee)}` : "Delivers"];
  if (info.area) parts.push(`to ${info.area}`);
  if (info.radiusKm != null) parts.push(`within ${info.radiusKm} km`);
  if (info.minOrder != null && info.minOrder > 0) parts.push(`minimum order ${formatKes(info.minOrder)}`);
  return parts.join(" ") + ".";
}

export default function ShopDelivery() {
  const qc = useQueryClient();
  const facts = useBusinessFacts().data;
  const planHasDelivery = usePlanFeatures().delivery;
  const uid = useId();
  const bandsQ = useQuery({ queryKey: BANDS_KEY, queryFn: api.getDeliveryBands, staleTime: 30000 });
  const savedBands = bandsQ.data;
  const saved = useMemo(() => fromFacts(facts, savedBands), [facts, savedBands]);
  const [value, setValue] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => { setValue(saved); setFieldErrors({}); setError(null); }, [saved]);
  if (!facts || bandsQ.isPending) return null;

  const set = (key) => (e) => { setValue((v) => ({ ...v, [key]: e.target.value })); setFieldErrors((f) => ({ ...f, [key]: undefined })); };
  const setBand = (i, key) => (e) => { setValue((v) => ({ ...v, bands: v.bands.map((b, j) => (j === i ? { ...b, [key]: e.target.value } : b)) })); setFieldErrors((f) => ({ ...f, bands: undefined })); };
  const addBand = () => setValue((v) => ({ ...v, bands: [...v.bands, { upToKm: "", fee: "" }] }));
  const dropBand = (i) => setValue((v) => { const bands = v.bands.filter((_, j) => j !== i); return { ...v, bands, byDistance: bands.length > 0 }; });
  const changed = JSON.stringify(value) !== JSON.stringify(saved);
  const area = [facts.town, facts.county].filter(Boolean).join(", ");

  const save = async () => {
    const checked = checkDeliverySetting({ offers: value.offers, fee: value.fee, radiusKm: value.radiusKm, area: value.area, minOrder: value.minOrder, notes: value.notes });
    const bandsChecked = value.byDistance ? checkDeliveryBands(value.bands.map((b) => ({ upToKm: b.upToKm, fee: b.fee }))) : { ok: true, value: [] };
    if (!checked.ok || !bandsChecked.ok) {
      setFieldErrors({ ...(checked.ok ? {} : checked.errors), ...(bandsChecked.ok ? {} : bandsChecked.errors) });
      setError("Fix the marked fields first.");
      return;
    }
    setBusy(true); setError(null);
    try {
      await api.setDelivery(checked.value);
      if (JSON.stringify(bandsChecked.value) !== JSON.stringify(savedBands ?? [])) await api.setDeliveryBands(bandsChecked.value);
      await Promise.all([qc.invalidateQueries({ queryKey: FACTS_KEY }), qc.invalidateQueries({ queryKey: BANDS_KEY }), qc.invalidateQueries({ queryKey: ["shop-preview"] })]);
      showToast("Delivery saved");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const field = (key, label, props = {}, hint) => {
    const code = fieldErrors[key];
    const msg = code ? FIELD_TEXT[code] ?? "This value is not valid." : null;
    return (
      <div className={styles.field}>
        <label className={styles.fieldLabel} htmlFor={`${uid}-${key}`}>{label}</label>
        <input id={`${uid}-${key}`} className={styles.input} value={value[key]} onChange={set(key)} aria-invalid={msg ? "true" : undefined} aria-describedby={msg ? `${uid}-${key}-e` : hint ? `${uid}-${key}-h` : undefined} disabled={busy} {...props} />
        {msg ? <p className={styles.error} id={`${uid}-${key}-e`} role="alert">{msg}</p> : hint && <p className={styles.rowHint} id={`${uid}-${key}-h`}>{hint}</p>}
      </div>
    );
  };

  return (
    <Section id="delivery" title="Delivery">
      <Row label="I deliver">
        <Switch checked={value.offers} onChange={(on) => setValue((v) => ({ ...v, offers: on }))} label="I deliver" disabled={busy || (!planHasDelivery && !value.offers)} />
      </Row>
      {!planHasDelivery && <p className={styles.note} role="note">Delivery is not part of your plan{value.offers ? ", so buyers no longer see it. You can switch it off here." : "."}</p>}
      {value.offers && (
        <>
          <Row label="Fee by distance" hint="One fee for each distance from your shop, by road, such as KES 100 up to 10 km and KES 150 up to 25 km.">
            <Switch checked={value.byDistance} onChange={(on) => setValue((v) => ({ ...v, byDistance: on, bands: on && !v.bands.length ? [{ upToKm: "", fee: "" }] : v.bands }))} label="Fee by distance" disabled={busy} />
          </Row>
          {value.byDistance ? (
            <fieldset className={styles.bands} disabled={busy}>
              <legend className={styles.fieldLabel}>Distance steps</legend>
              {value.bands.map((b, i) => (
                <div className={styles.bandRow} key={i}>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel} htmlFor={`${uid}-bk${i}`}>{`Step ${i + 1}: up to (km)`}</label>
                    <input id={`${uid}-bk${i}`} className={styles.input} inputMode="decimal" placeholder={i === 0 ? "For example 10" : "Further than the step before"} value={b.upToKm} onChange={setBand(i, "upToKm")} />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel} htmlFor={`${uid}-bf${i}`}>{`Step ${i + 1}: fee (KES)`}</label>
                    <input id={`${uid}-bf${i}`} className={styles.input} inputMode="decimal" placeholder="0 is free" value={b.fee} onChange={setBand(i, "fee")} />
                  </div>
                  <button type="button" className={styles.linkBtn} onClick={() => dropBand(i)}>{`Remove step ${i + 1}`}</button>
                </div>
              ))}
              {fieldErrors.bands && <p className={styles.error} role="alert">{FIELD_TEXT[fieldErrors.bands] ?? "Check the distance steps."}</p>}
              <p className={styles.rowHint}>Anywhere further than the last step is pick up only. Distance is by road, estimated from the map.</p>
              {value.bands.length < DELIVERY_LIMITS.bandsMax && <button type="button" className={styles.linkBtn} onClick={addBand}>Add a step</button>}
            </fieldset>
          ) : (
            <div className={styles.grid3}>
              {field("fee", "Delivery fee (KES)", { inputMode: "decimal", placeholder: "For example 150" }, "Leave empty if it varies. 0 is free.")}
              {field("radiusKm", "How far you deliver (km)", { inputMode: "decimal", placeholder: "For example 5" })}
            </div>
          )}
          <div className={styles.grid3}>
            {field("minOrder", "Minimum order (KES)", { inputMode: "decimal", placeholder: "Optional" })}
          </div>
          {field("area", "Where you deliver", { placeholder: "For example Westlands and Parklands", maxLength: DELIVERY_LIMITS.areaMax + 20 })}
          {field("notes", "Notes for buyers", { placeholder: "For example Orders before noon go out the same day", maxLength: DELIVERY_LIMITS.notesMax + 20 })}
        </>
      )}
      <div className={styles.preview}>
        <strong>What buyers will read</strong>
        <span role="status" data-testid="delivery-preview">{previewLine(value, area)}</span>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.actions}>
        <Button size="sm" onClick={save} disabled={!changed || busy}>{busy ? "Saving…" : "Save delivery"}</Button>
        {changed && !busy && <button type="button" className={styles.linkBtn} onClick={() => { setValue(saved); setFieldErrors({}); setError(null); }}>Undo changes</button>}
      </div>
    </Section>
  );
}
