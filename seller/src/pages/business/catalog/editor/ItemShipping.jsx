import { useId, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBan, faPlaneDeparture } from "@fortawesome/free-solid-svg-icons";
import { checkItemShipping, countryName, homeCountryOf, overseasInfo, shipSummary } from "@epicmkt/shared";
import styles from "./sections.module.css";
import editorStyles from "./editor.module.css";

export const SHIPPING_EMPTY = { localOnly: false, blocked: [] };

const MODES = [
  { id: "shop", label: "Wherever my shop ships" },
  { id: "kenya", label: "Own country only" },
  { id: "some", label: "Not to some countries" }
];
const modeOf = (v) => (v.localOnly ? "kenya" : v.blocked.length > 0 ? "some" : "shop");

/** What buyers read, in the same words as the item page. Always says something: the countries, the shop's own country only, or no overseas shipment. */
export function shippingPreview(value, shop) {
  const sum = shipSummary({ shop: { overseas: shop }, item: { localOnly: value.localOnly === true, blockedCountries: value.blocked } });
  if (sum.localOnly) return [{ key: "kenya", title: `Overseas shipment: ${countryName(sum.home)} only` }];
  const out = [];
  if (sum.allowed.length) out.push({ key: "to", title: `Overseas shipment: ${sum.allowed.map(countryName).join(", ")}` });
  else out.push({ key: "none", title: "No overseas shipment" });
  if (sum.allowed.length && sum.blocked.length) out.push({ key: "except", icon: faBan, title: `Except ${sum.blocked.map(countryName).join(", ")}` });
  return out;
}

// Where this item may go, in the Price and stock step beside delivery. Saved with the item (Add item too).
export default function ItemShipping({ value, onChange, shop }) {
  const uid = useId();
  const info = overseasInfo({ overseas: shop });
  const home = homeCountryOf({ overseas: shop });
  const [mode, setMode] = useState(modeOf(value));
  const pick = (id) => {
    setMode(id);
    onChange(id === "kenya" ? { localOnly: true, blocked: [] } : id === "some" ? { localOnly: false, blocked: value.blocked } : SHIPPING_EMPTY);
  };
  const toggle = (code) => onChange({ localOnly: false, blocked: value.blocked.includes(code) ? value.blocked.filter((c) => c !== code) : [...value.blocked, code] });
  const preview = shippingPreview(value, shop);
  const invalid = checkItemShipping(value, home).length > 0;
  return (
    <div className={styles.shipRow} data-area="shipping">
      <div className={styles.shipPick}>
        <label htmlFor={`${uid}-mode`} className={styles.shipLabel}>Ships to</label>
        <select id={`${uid}-mode`} className={styles.shipSelect} value={mode} onChange={(e) => pick(e.target.value)}>
          {MODES.map((m) => <option key={m.id} value={m.id} disabled={m.id === "some" && !info.ships}>{m.id === "kenya" ? `${countryName(home)} only` : m.label}</option>)}
        </select>
        {preview.map((p) => (
          <span key={p.key} className={styles.shipPill} data-key={p.key} aria-label="How buyers see this">
            <FontAwesomeIcon icon={p.icon ?? faPlaneDeparture} className={styles.shipIcon} aria-hidden="true" /> {p.title}
          </span>
        ))}
      </div>
      {mode === "kenya" && <p className={editorStyles.hint}>Buyers in other countries are told this item is not available to them. They can still message you.</p>}
      {!info.ships && <p className={editorStyles.hint}>Your shop does not ship overseas yet. To leave out single countries, switch on Settings, Overseas shipment.</p>}
      {mode === "some" && info.ships && (
        <fieldset className={styles.countryChips}>
          <legend className={styles.legend}>Do not ship this item to</legend>
          {info.countries.map((code) => (
            <label key={code} className={styles.countryChip} data-on={value.blocked.includes(code) ? "" : undefined}>
              <input type="checkbox" checked={value.blocked.includes(code)} onChange={() => toggle(code)} />
              {countryName(code)}
            </label>
          ))}
        </fieldset>
      )}
      {mode === "some" && value.blocked.length === 0 && info.ships && <p className={editorStyles.hint} role="status">Tick at least one country, or choose Wherever my shop ships.</p>}
      {invalid && <p className={editorStyles.error} role="alert">Pick countries from your shipping list.</p>}
    </div>
  );
}
