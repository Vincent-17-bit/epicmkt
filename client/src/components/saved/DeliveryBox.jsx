import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faStore, faTruckFast } from "@fortawesome/free-solid-svg-icons";
import { t } from "../../i18n/index.js";
import { fill } from "./model.js";
import styles from "./ShopGroup.module.css";

export default function DeliveryBox({ delivery }) {
  if (!delivery) return null;
  const delivers = delivery.deliver.length > 0;
  return (
    <div className={styles.delivery} data-testid="saved-delivery" data-state={delivers ? "delivers" : "none"}>
      <span className={styles.deliveryTile} aria-hidden="true"><FontAwesomeIcon icon={delivers ? faTruckFast : faStore} /></span>
      <div className={styles.deliveryText}>
        <p className={styles.deliveryLine}>{delivers ? t("delivery.available") : t("delivery.pickupOnly")}</p>
        {delivers && delivery.pickup.length > 0 && <p className={styles.note}>{fill("delivery.pickupItems", { names: delivery.pickup.map((l) => l.name).join(", ") })}</p>}
      </div>
    </div>
  );
}
