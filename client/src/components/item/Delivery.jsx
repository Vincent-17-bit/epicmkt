import { deliveryInfo, itemDeliveryInfo } from "@epicmkt/shared";

import { t } from "../../i18n/index.js";
import styles from "./Delivery.module.css";

export const directionsHref = (seller) =>
  Number.isFinite(Number(seller?.lat)) && Number.isFinite(Number(seller?.lng)) && seller.lat != null && seller.lng != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${seller.lat},${seller.lng}`
    : null;

export default function Delivery({ ctx }) {
  const seller = ctx?.seller;
  const own = ctx?.item?.deliveryOverride ?? null;

  if (!seller || (!own && (!seller.delivery || typeof seller.delivery !== "object"))) return null;

  const info = itemDeliveryInfo(own, deliveryInfo(seller));
  const shopArea = seller.area || seller.townName || seller.town || "";

  return (
    <section className={styles.root} aria-label={t("delivery.heading")} data-state={info.offers ? "delivers" : "none"}>
      <p className={styles.line}>{info.offers ? t("delivery.available") : shopArea ? `${t("delivery.pickupOnly")} · ${shopArea}` : t("delivery.pickupOnly")}</p>
    </section>
  );
}
