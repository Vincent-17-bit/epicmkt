import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { formatKes } from "@epicmkt/shared";
import { t } from "../../i18n/index.js";
import { external } from "./links.js";
import { InlineSave } from "./SaveItem.jsx";
import saveStyles from "./SaveItem.module.css";
import styles from "../ItemDetail.module.css";

/** The main action, straight under the quantity: order on WhatsApp with the total. */
export default function OrderNow({ ctx }) {
  const { orderHref, order, onChat } = ctx;
  const total = order && Number.isFinite(order.total) ? formatKes(order.total) : "";
  // Save sits beside the order button so it is next to the options and quantity the buyer just chose. Without an order link it stands alone.
  return (
    <div className={saveStyles.orderRow} data-testid="order-row">
      {orderHref && (
        <a href={orderHref} {...external} className={styles.orderInline} data-testid="order-whatsapp-inline" onClick={onChat("order")}>
          <FontAwesomeIcon icon={faWhatsapp} className={styles.icon} aria-hidden="true" />
          <span>{t("item.orderWhatsapp")}</span>
          {total && <span className={styles.orderTotal}>{total}</span>}
        </a>
      )}
      <InlineSave ctx={ctx} />
    </div>
  );
}
