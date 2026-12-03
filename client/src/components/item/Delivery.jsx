import { useId } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faStore, faTruck } from "@fortawesome/free-solid-svg-icons";
import { deliveryInfo, itemDeliveryInfo } from "@epicmkt/shared";

import { t } from "../../i18n/index.js";
import { useDeliveryChoice } from "../../stores/deliveryChoice.js";
import styles from "./Delivery.module.css";

const fill = (key, values) => Object.entries(values).reduce((text, [k, v]) => text.replaceAll(`{${k}}`, v), t(key));

export const directionsHref = (seller) =>
  Number.isFinite(Number(seller?.lat)) && Number.isFinite(Number(seller?.lng)) && seller.lat != null && seller.lng != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${seller.lat},${seller.lng}`
    : null;

/**
 * The "Delivery" row near the price: this item is delivered, or it is collected from the shop. The item's own setting decides when the seller
 * set one (migration 0138: delivered, or pickup only); otherwise the shop's. State is carried by words and an icon, never colour alone.
 */
export default function Delivery({ ctx }) {
  const seller = ctx?.seller;
  const uid = useId();
  const own = ctx?.item?.deliveryOverride ?? null;
  const chosen = useDeliveryChoice((st) => (seller ? st.choice[seller.id] ?? null : null));
  const setChoice = useDeliveryChoice((st) => st.setChoice);

  // No `delivery` object at all means this page has no delivery data (an old payload): show nothing rather than guess "No delivery",
  // unless the item has its own setting.
  if (!seller || (!own && (!seller.delivery || typeof seller.delivery !== "object"))) return null;

  const info = itemDeliveryInfo(own, deliveryInfo(seller));
  const shopArea = seller.area || seller.townName || seller.town || "";
  const href = directionsHref(seller);

  if (!info.offers) {
    return (
      <section className={styles.root} aria-label={t("delivery.heading")} data-state="none">
        <p className={styles.line}>
          <FontAwesomeIcon icon={faStore} className={styles.iconMuted} aria-hidden="true" />
          <span><strong>{info.pickupOnly ? t("delivery.pickupOnly") : t("delivery.none")}</strong></span>
        </p>
        <p className={styles.sub}>{shopArea ? fill("delivery.pickup", { shop: seller.name, area: shopArea }) : fill("delivery.pickupNoArea", { shop: seller.name })}</p>
        {href && <a className={styles.inlineLink} href={href} target="_blank" rel="noopener noreferrer">{t("delivery.directions")}<span className={styles.sr}> ({seller.name})</span></a>}
      </section>
    );
  }

  return (
    <section className={styles.root} aria-label={t("delivery.heading")} data-state="delivers">
      <p className={styles.line}>
        <FontAwesomeIcon icon={faTruck} className={styles.icon} aria-hidden="true" />
        <span><strong className={styles.headline}>{t("delivery.available")}</strong></span>
      </p>
      {seller.id && (
        <fieldset className={styles.choice}>
          <legend className={styles.choiceLegend}>{t("delivery.choice")}</legend>
          {[["delivery", "delivery.choiceDelivery"], ["pickup", "delivery.choicePickup"]].map(([value, label]) => (
            <label key={value} className={styles.choiceOption}>
              <input type="radio" name={`${uid}-choice`} value={value} checked={chosen === value} onChange={() => setChoice(seller.id, value)} />
              <span>{t(label)}</span>
            </label>
          ))}
        </fieldset>
      )}
    </section>
  );
}
