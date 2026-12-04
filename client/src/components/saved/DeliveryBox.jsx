import { useId } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faStore, faTruck } from "@fortawesome/free-solid-svg-icons";
import { t } from "../../i18n/index.js";
import { useDeliveryChoice } from "../../stores/deliveryChoice.js";
import { fill } from "./model.js";
import styles from "./ShopGroup.module.css";

// The shop box's delivery choice, as one small switch: Deliver | Pick up. A shop that only hands things over says "Pick up only" and nothing
// else. `delivery` is groupDelivery(lines, shop): the saved items that are delivered and the ones that can only be collected. Nothing here ever
// disables sending.
export default function DeliveryBox({ businessId, delivery }) {
  const uid = useId();
  const chosen = useDeliveryChoice((s) => s.choice[businessId] ?? null);
  const setChoice = useDeliveryChoice((s) => s.setChoice);
  if (!delivery) return null;
  const delivers = delivery.deliver.length > 0;
  return (
    <div className={styles.delivery} data-testid="saved-delivery">
      {delivers ? (
        <fieldset className={styles.segment}>
          <legend className="sr-only">{t("saved.deliveryChoice")}</legend>
          {[["delivery", "saved.deliver", faTruck], ["pickup", "saved.pickUp", faStore]].map(([value, label, icon]) => (
            <label key={value} className={styles.segmentOption}>
              <input type="radio" name={`${uid}-choice`} value={value} checked={chosen === value} onChange={() => setChoice(businessId, value)} />
              <span>
                <FontAwesomeIcon icon={icon} aria-hidden="true" />
                {t(label)}
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className={styles.pickOnly}>
          <FontAwesomeIcon icon={faStore} aria-hidden="true" />
          {t("saved.pickUpOnly")}
        </p>
      )}
      {delivers && delivery.pickup.length > 0 && <p className={styles.note}>{fill("saved.pickUpItems", { names: delivery.pickup.map((l) => l.name).join(", ") })}</p>}
    </div>
  );
}
