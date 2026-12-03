import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLocationArrow, faStore, faTruckFast } from "@fortawesome/free-solid-svg-icons";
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

  if (info.offers) {
    return (
      <section className={styles.root} aria-label={t("delivery.heading")} data-state="delivers">
        <span className={styles.tile} aria-hidden="true"><FontAwesomeIcon icon={faTruckFast} /></span>
        <div className={styles.text}>
          <strong className={styles.title}>{t("delivery.available")}</strong>
          <span className={styles.sub}>{fill("delivery.from", { shop: seller.name })}</span>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.root} aria-label={t("delivery.heading")} data-state="none">
      <span className={styles.tile} aria-hidden="true"><FontAwesomeIcon icon={faStore} /></span>
      <div className={styles.text}>
        <strong className={styles.title}>{info.pickupOnly ? t("delivery.pickupOnly") : t("delivery.none")}</strong>
        <span className={styles.sub}>{shopArea ? fill("delivery.pickup", { shop: seller.name, area: shopArea }) : fill("delivery.pickupNoArea", { shop: seller.name })}</span>
      </div>
      {href && (
        <a className={styles.action} href={href} target="_blank" rel="noopener noreferrer">
          <FontAwesomeIcon icon={faLocationArrow} aria-hidden="true" />
          {t("delivery.directions")}<span className={styles.sr}> ({seller.name})</span>
        </a>
      )}
    </section>
  );
}
