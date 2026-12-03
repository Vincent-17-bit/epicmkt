import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBan, faEarthAfrica, faLocationDot } from "@fortawesome/free-solid-svg-icons";
import { countryName, shipSummary } from "@epicmkt/shared";
import { t } from "../../i18n/index.js";
import styles from "./ShipBadge.module.css";

const ICON = { info: faEarthAfrica, caution: faLocationDot, warning: faBan };
const SHOWN = 4;
const fill = (key, values) => Object.entries(values).reduce((text, [k, v]) => text.replace(`{${k}}`, v), t(key));
const names = (codes) => {
  const list = codes.map(countryName);
  return list.length > SHOWN ? `${list.slice(0, SHOWN).join(", ")} +${list.length - SHOWN}` : list.join(", ");
};

/** What the seller set, as pills: Kenya only, the countries it ships to, the countries it must not go to. Empty when the seller set nothing. */
export function shipPills(summary) {
  if (summary.localOnly) return [{ tone: "caution", text: t("ship.kenyaOnlyTitle") }];
  const out = [];
  if (summary.allowed.length) out.push({ tone: "info", text: fill("ship.to", { country: names(summary.allowed) }) });
  if (summary.blocked.length) out.push({ tone: "warning", text: fill("ship.blocked", { country: names(summary.blocked) }) });
  return out;
}

/** A slim line under the price. Nothing at all unless the seller ships overseas or limited this item. */
export default function ShipBadge({ ctx }) {
  if (!ctx?.seller) return null;
  const summary = shipSummary({ shop: ctx.seller, item: ctx.item });
  const pills = shipPills(summary);
  if (!pills.length) return null;
  return (
    <div className={styles.row} data-testid="ship-badge">
      {pills.map((p) => (
        <p key={p.tone} className={styles.pill} data-tone={p.tone}>
          <FontAwesomeIcon icon={ICON[p.tone]} aria-hidden="true" />
          <span>{p.text}</span>
        </p>
      ))}
      {summary.allowed.length > 0 && summary.note && <p className={styles.sub}>{summary.note}</p>}
    </div>
  );
}
