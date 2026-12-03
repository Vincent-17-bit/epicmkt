import { useId, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBan, faEarthAfrica, faLocationDot } from "@fortawesome/free-solid-svg-icons";
import { checkItemShipping, cleanCountries, countryName, overseasInfo } from "@epicmkt/shared";
import styles from "./sections.module.css";
import editorStyles from "./editor.module.css";

export const SHIPPING_EMPTY = { localOnly: false, blocked: [] };

const MODES = [
  { id: "shop", label: "Wherever my shop ships" },
  { id: "kenya", label: "Kenya only" },
  { id: "some", label: "Not to some countries" }
];
const modeOf = (v) => (v.localOnly ? "kenya" : v.blocked.length > 0 ? "some" : "shop");

/** The one line a buyer abroad reads, in the colour of its weight. Null when there is nothing to say. */
export function shippingPreview(value, shop) {
  const v = { localOnly: value.localOnly === true, blocked: cleanCountries(value.blocked) };
  if (v.localOnly) return { tone: "caution", icon: faLocationDot, title: "Sold in Kenya only" };
  if (v.blocked.length > 0) return { tone: "warning", icon: faBan, title: `Not available in ${v.blocked.map(countryName).join(", ")}` };
  return overseasInfo({ overseas: shop }).ships ? { tone: "info", icon: faEarthAfrica, title: "Ships overseas" } : null;
}

// Where this item may go, in the Price and stock step beside delivery. Saved with the item (Add item too).
export default function ItemShipping({ value, onChange, shop }) {
  const uid = useId();
  const info = overseasInfo({ overseas: shop });
  const [mode, setMode] = useState(modeOf(value));
  const pick = (id) => {
    setMode(id);
    onChange(id === "kenya" ? { localOnly: true, blocked: [] } : id === "some" ? { localOnly: false, blocked: value.blocked } : SHIPPING_EMPTY);
  };
  const toggle = (code) => onChange({ localOnly: false, blocked: value.blocked.includes(code) ? value.blocked.filter((c) => c !== code) : [...value.blocked, code] });
  const preview = shippingPreview(value, shop);
  const invalid = checkItemShipping(value).length > 0;
  return (
    <div className={styles.shipRow} data-area="shipping">
      <div className={styles.shipPick}>
        <label htmlFor={`${uid}-mode`} className={styles.shipLabel}>Ships to</label>
        <select id={`${uid}-mode`} className={styles.shipSelect} value={mode} onChange={(e) => pick(e.target.value)}>
          {MODES.map((m) => <option key={m.id} value={m.id} disabled={m.id === "some" && !info.ships}>{m.label}</option>)}
        </select>
        {preview && (
          <span className={styles.shipPill} data-tone={preview.tone} aria-label="How buyers see this">
            <FontAwesomeIcon icon={preview.icon} aria-hidden="true" /> {preview.title}
          </span>
        )}
      </div>
      {mode === "kenya" && <p className={editorStyles.hint}>Buyers in other countries are told this item is not available to them. They can still message you.</p>}
      {!info.ships && <p className={editorStyles.hint}>Your shop does not ship overseas yet. To leave out single countries, switch on Settings, Overseas shipping.</p>}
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
