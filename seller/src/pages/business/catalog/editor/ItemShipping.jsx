import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleExclamation, faCircleInfo, faEarthAfrica, faLocationDot, faTriangleExclamation } from "@fortawesome/free-solid-svg-icons";
import { checkItemShipping, cleanCountries, countryName, overseasInfo } from "@epicmkt/shared";
import styles from "./sections.module.css";
import editorStyles from "./editor.module.css";

export const SHIPPING_EMPTY = { localOnly: false, blocked: [] };

const MODES = [
  { id: "shop", label: "Wherever my shop ships", icon: faEarthAfrica, hint: "Follows your Overseas shipping list in Settings." },
  { id: "kenya", label: "Kenya only", icon: faLocationDot, hint: "For goods not allowed abroad, such as Kensalt." },
  { id: "some", label: "Not to some countries", icon: faTriangleExclamation, hint: "Pick the countries where this item must not go." }
];
const modeOf = (v) => (v.localOnly ? "kenya" : v.blocked.length > 0 ? "some" : "shop");

/** What a buyer in a country will read about this item: the same three tones as the notes. */
export function shippingPreview(value, shop) {
  const v = { localOnly: value.localOnly === true, blocked: cleanCountries(value.blocked) };
  if (v.localOnly) return { tone: "caution", icon: faTriangleExclamation, title: "Sold in Kenya only", text: "Buyers in other countries read “Not available in” their country. They can still message you." };
  if (v.blocked.length > 0) return { tone: "warning", icon: faCircleExclamation, title: `Not available in ${v.blocked.map(countryName).join(", ")}`, text: "Buyers in these countries read this on the item. They can still message you." };
  const info = overseasInfo({ overseas: shop });
  if (info.ships) return { tone: "info", icon: faCircleInfo, title: "Ships overseas", text: `Buyers in ${info.countries.map(countryName).join(", ")} see that this item can be shipped to them.` };
  return null;
}

// Where this item may go, next to the notes buyers must see. It is saved with the item (Add item too): Kenya only, or a list of countries it must not go to.
export default function ItemShipping({ value, onChange, shop, errors = [] }) {
  const info = overseasInfo({ overseas: shop });
  const [mode, setMode] = useState(modeOf(value));
  const pick = (id) => setMode(id) || onChange(id === "kenya" ? { localOnly: true, blocked: [] } : id === "some" ? { localOnly: false, blocked: value.blocked } : SHIPPING_EMPTY);
  const toggle = (code) => onChange({ localOnly: false, blocked: value.blocked.includes(code) ? value.blocked.filter((c) => c !== code) : [...value.blocked, code] });
  const preview = shippingPreview(value, shop);
  const problem = checkItemShipping(value).length > 0 || errors.length > 0;
  return (
    <div className={editorStyles.subBlock} data-area="shipping">
      <h3 className={editorStyles.subTitle}>Where can this item go? (optional)</h3>
      <p className={editorStyles.hint}>
        Some goods are not allowed in other countries. Say so here and buyers there are told on the item page, right under the notes. Most items need no change.
      </p>
      <fieldset className={styles.tones}>
        <legend className={styles.legend}>Where this item may be shipped</legend>
        {MODES.map((m) => {
          const off = m.id === "some" && !info.ships;
          return (
            <label key={m.id} className={styles.tone} data-tone={m.id === "kenya" ? "caution" : m.id === "some" ? "warning" : "info"} data-on={mode === m.id ? "" : undefined} aria-disabled={off || undefined}>
              <input type="radio" name="item-ship-mode" value={m.id} checked={mode === m.id} disabled={off} onChange={() => pick(m.id)} />
              <FontAwesomeIcon icon={m.icon} aria-hidden="true" /> {m.label}
            </label>
          );
        })}
      </fieldset>
      <p className={editorStyles.hint}>{mode === "some" ? "" : MODES.find((m) => m.id === mode).hint}</p>
      {!info.ships && <p className={editorStyles.hint}>Your shop does not ship overseas yet. To pick single countries, switch on Settings, Overseas shipping and choose where you ship.</p>}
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
      {problem && <p className={editorStyles.error} role="alert">Pick countries from your shipping list.</p>}
      {preview && (
        <div className={styles.notePreview} data-tone={preview.tone} aria-label="How buyers see this">
          <FontAwesomeIcon icon={preview.icon} className={styles.noteIcon} aria-hidden="true" />
          <div>
            <strong>{preview.title}</strong>
            <p>{preview.text}</p>
          </div>
        </div>
      )}
    </div>
  );
}
