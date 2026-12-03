import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faShop, faStore, faTruckFast } from "@fortawesome/free-solid-svg-icons";
import { itemDeliveryInfo } from "@epicmkt/shared";
import { useBusinessFacts } from "../../../../lib/useBusinessFacts.js";
import { usePlanFeatures } from "../../../../lib/usePlanFeatures.js";
import { previewLine } from "../../../../settings/ShopDelivery.jsx";
import styles from "./sections.module.css";
import editorStyles from "./editor.module.css";

export function buyerLine(info) {
  if (info.offers) return "Delivery available.";
  return info.pickupOnly ? "Pickup only: buyers collect it from you." : "No delivery: buyers collect it from you.";
}

const MODES = [
  { id: "shop", label: "Same as my shop", icon: faShop },
  { id: "custom", label: "Delivered", icon: faTruckFast },
  { id: "none", label: "Pickup only", icon: faStore }
];

export default function DeliveryEditor({ value, onChange }) {
  const facts = useBusinessFacts().data;
  const planHasDelivery = usePlanFeatures().delivery !== false;
  const mode = value?.mode ?? "shop";
  const town = [facts?.town, facts?.county].filter(Boolean).join(", ");
  const shopOffers = facts?.delivers === true;
  const info = itemDeliveryInfo(mode === "shop" ? null : { mode }, { offers: shopOffers });

  return (
    <div className={styles.deliveryBlock} data-area="delivery">
      <p className={editorStyles.hint}>Most items follow your shop. Change it here only when this item is different, like a heavy sofa that is collected or a service done at the buyer's home.</p>
      <fieldset className={styles.modes}>
        <legend className={styles.legend}>How this item reaches the buyer</legend>
        {MODES.map((m) => {
          const off = m.id === "custom" && !planHasDelivery && mode !== "custom";
          return (
            <label key={m.id} className={styles.mode} data-on={mode === m.id ? "" : undefined} data-off={off ? "" : undefined}>
              <input type="radio" name="dl-mode" value={m.id} checked={mode === m.id} disabled={off} onChange={() => onChange({ ...value, mode: m.id })} />
              <FontAwesomeIcon icon={m.icon} className={styles.modeIcon} aria-hidden="true" />
              <span className={styles.modeText}>
                <strong>{m.label}</strong>
                <span>{m.id === "shop" ? (facts ? previewLine(shopOffers, town) : "Your shop's delivery setting.")
                  : m.id === "custom" ? (planHasDelivery ? "This item is delivered." : "Delivery is not part of your plan.")
                  : "No delivery for this item: buyers collect it."}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
      {mode === "shop" && <p className={editorStyles.hint}>Change your shop's delivery in <Link to="/business/settings#delivery">Settings, Delivery</Link>.</p>}
      <p className={styles.buyerSees} role="status"><span>Buyers see:</span> {buyerLine(info)}</p>
    </div>
  );
}
