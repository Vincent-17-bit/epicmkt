import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBan, faPlaneDeparture, faStore, faTruckFast } from "@fortawesome/free-solid-svg-icons";
import { deliveryInfo, itemDeliveryInfo, shipSummary } from "@epicmkt/shared";

import { t } from "../../i18n/index.js";
import { countryList } from "./shipPills.js";
import styles from "./Delivery.module.css";

export const directionsHref = (seller) =>
  Number.isFinite(Number(seller?.lat)) && Number.isFinite(Number(seller?.lng)) && seller.lat != null && seller.lng != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${seller.lat},${seller.lng}`
    : null;

export function deliveryRows({ seller, item }) {
  const own = item?.deliveryOverride ?? null;
  const rows = [];
  if (own || (seller.delivery && typeof seller.delivery === "object")) {
    const info = itemDeliveryInfo(own, deliveryInfo(seller));
    const area = seller.area || seller.townName || seller.town || "";
    rows.push({ key: "delivery", icon: info.offers ? faTruckFast : faStore, label: t("delivery.heading"), value: info.offers ? t("delivery.yes") : area ? `${t("delivery.pickupOnly")} · ${area}` : t("delivery.pickupOnly") });
  }
  const ship = shipSummary({ shop: seller, item });
  if (ship.localOnly) rows.push({ key: "overseas", icon: faPlaneDeparture, label: t("ship.overseas"), value: t("ship.kenyaOnly") });
  else {
    if (ship.allowed.length) rows.push({ key: "overseas", icon: faPlaneDeparture, label: t("ship.overseas"), value: countryList(ship.allowed), note: ship.note });
    if (ship.blocked.length) rows.push({ key: "blocked", icon: faBan, label: t("ship.notTo"), value: countryList(ship.blocked) });
  }
  return rows;
}

export default function Delivery({ ctx }) {
  const seller = ctx?.seller;
  if (!seller) return null;
  const rows = deliveryRows({ seller, item: ctx.item });
  if (!rows.length) return null;

  return (
    <section className={styles.root} aria-label={t("delivery.heading")}>
      <dl className={styles.list}>
        {rows.map((r) => (
          <div key={r.key} className={styles.row} data-row={r.key}>
            <dt><FontAwesomeIcon icon={r.icon} className={styles.icon} aria-hidden="true" />{r.label}</dt>
            <dd>{r.value}{r.note && <span className={styles.note}>{r.note}</span>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
