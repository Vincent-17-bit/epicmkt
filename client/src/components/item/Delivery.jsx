import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faStore, faTruckFast } from "@fortawesome/free-solid-svg-icons";
import { deliveryInfo, itemDeliveryInfo } from "@epicmkt/shared";

import { t } from "../../i18n/index.js";
import styles from "./Delivery.module.css";

const fill = (key, values) => Object.entries(values).reduce((text, [k, v]) => text.replaceAll(`{${k}}`, v), t(key));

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
  const href = directionsHref(seller);

  const Icon = info.offers ? faTruckFast : faStore;
  return (
    <section className={styles.root} aria-label={t("delivery.heading")} data-state={info.offers ? "delivers" : "none"}>
      <FontAwesomeIcon icon={Icon} className={styles.icon} aria-hidden="true" />
      <p className={styles.line}>
        <strong>{info.offers ? t("delivery.available") : info.pickupOnly ? t("delivery.pickupOnly") : t("delivery.none")}</strong>
        {!info.offers && <span className={styles.sub}>{shopArea ? fill("delivery.pickup", { area: shopArea }) : t("delivery.pickupNoArea")}</span>}
        {!info.offers && href && <a className={styles.action} href={href} target="_blank" rel="noopener noreferrer">{t("delivery.directions")}<span className={styles.sr}> ({seller.name})</span></a>}
      </p>
    </section>
  );
}
