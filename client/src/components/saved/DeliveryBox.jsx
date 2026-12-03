import { useId } from "react";
import { t } from "../../i18n/index.js";
import { useDeliveryChoice } from "../../stores/deliveryChoice.js";
import { fill } from "./model.js";
import styles from "./ShopGroup.module.css";

// The shop box's delivery line and the way to choose it. `delivery` is groupDelivery(lines, shop): the saved items that are delivered and the ones
// that can only be collected. Nothing here ever disables sending.
export default function DeliveryBox({ businessId, delivery }) {
  const uid = useId();
  const chosen = useDeliveryChoice((s) => s.choice[businessId] ?? null);
  const setChoice = useDeliveryChoice((s) => s.setChoice);
  if (!delivery) return null;
  const delivers = delivery.deliver.length > 0;
  return (
    <div className={styles.delivery} data-testid="saved-delivery">
      <p className={styles.deliveryLine}>{delivers ? t("delivery.available") : t("delivery.pickupOnly")}</p>
      {delivers && delivery.pickup.length > 0 && <p className={styles.note}>{fill("delivery.pickupItems", { names: delivery.pickup.map((l) => l.name).join(", ") })}</p>}
      {delivers && (
        <fieldset className={styles.choice}>
          <legend className={styles.choiceLegend}>{t("delivery.choice")}</legend>
          {[["delivery", "delivery.choiceDelivery"], ["pickup", "delivery.choicePickup"]].map(([value, label]) => (
            <label key={value} className={styles.choiceOption}>
              <input type="radio" name={`${uid}-choice`} value={value} checked={chosen === value} onChange={() => setChoice(businessId, value)} />
              <span>{t(label)}</span>
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}
