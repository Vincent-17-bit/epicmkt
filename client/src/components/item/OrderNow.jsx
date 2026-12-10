import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { formatMoney } from "@epicmkt/shared";
import { t } from "../../i18n/index.js";
import { external } from "./links.js";
import styles from "../ItemDetail.module.css";

/** The main action, straight under the quantity: order on WhatsApp with the total. */
export default function OrderNow({ ctx }) {
  const { orderHref, order, onChat } = ctx;
  if (!orderHref) return null;
  const total = order && Number.isFinite(order.total) ? formatMoney(order.total, order.currency) : "";
  return (
    <a href={orderHref} {...external} className={styles.orderInline} data-testid="order-whatsapp-inline" onClick={onChat("order")}>
      <FontAwesomeIcon icon={faWhatsapp} className={styles.icon} aria-hidden="true" />
      <span>{t("item.orderWhatsapp")}</span>
      {total && <span className={styles.orderTotal}>{total}</span>}
    </a>
  );
}
