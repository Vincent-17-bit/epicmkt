import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faLocationDot, faPlaneDeparture, faTruckFast } from "@fortawesome/free-solid-svg-icons";
import { ShopMap, MapActions } from "@epicmkt/ui";
import { countryName, deliveryInfo, formatDistance, itemDeliveryInfo, shipSummary } from "@epicmkt/shared";

import { t } from "../../i18n/index.js";
import { isServiceItem } from "../../lib/listing.js";
import { homeOnly } from "./shipPills.js";
import styles from "./Delivery.module.css";

const SHOWN = 5;

export const directionsHref = (seller) =>
  Number.isFinite(Number(seller?.lat)) && Number.isFinite(Number(seller?.lng)) && seller.lat != null && seller.lng != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${seller.lat},${seller.lng}`
    : null;

export function deliveryRows({ seller, item, store = false }) {
  const own = item?.deliveryOverride ?? null;
  const rows = [];
  if (store || own || (seller.delivery && typeof seller.delivery === "object")) {
    const info = itemDeliveryInfo(own, deliveryInfo(seller));
    const area = seller.area || seller.townName || seller.town || "";
    rows.push({ key: "delivery", icon: faTruckFast, label: t("delivery.local"), value: info.offers ? t("delivery.yes") : t("ship.none"), none: !info.offers });
    if (own?.mode !== "custom") rows.push({ key: "pickup", ring: faLocationDot, label: t("delivery.pickup"), value: area || t("delivery.atShop") });
  }
  const ship = shipSummary({ shop: seller, item });
  const row = { key: "overseas", icon: faPlaneDeparture, label: t("ship.overseas") };
  if (ship.localOnly) rows.push({ ...row, value: homeOnly(ship) });
  else if (ship.allowed.length) rows.push({ ...row, countries: ship.allowed, except: ship.blocked, note: ship.note });
  else rows.push({ ...row, none: true, value: t("ship.none") });
  return rows;
}

function Countries({ codes }) {
  const [open, setOpen] = useState(false);
  const names = codes.map(countryName);
  const more = names.length - SHOWN;
  const list = open || more <= 1 ? names : names.slice(0, SHOWN);
  return (
    <>
      {list.join(", ")}
      {!open && more > 1 && <> <button type="button" className={styles.more} onClick={() => setOpen(true)} aria-expanded="false">{`+${more} more`}</button></>}
    </>
  );
}

function Where({ seller, business, distanceKm }) {
  const lat = Number(seller.lat);
  const lng = Number(seller.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0) || seller.lat == null || seller.lng == null) return null;
  const place = [seller.townName || business?.area || "", business?.county && business.county !== (seller.townName || business?.area) ? business.county : ""].filter(Boolean).join(", ");
  return (
    <div className={styles.where} id="item-store-map">
      <h3 className={styles.whereTitle}>{t("delivery.whereTitle")}</h3>
      <ShopMap name={seller.name} lat={lat} lng={lng} interactive={false} className={styles.map} />
      <p className="sr-only">{`Map: ${seller.name} is in ${place || "the pinned area"}.`}</p>
      <div className={styles.foot}>
        <p className={styles.place}>
          <strong>{place || seller.name}</strong>
          {Number.isFinite(distanceKm) ? ` · ${formatDistance(distanceKm)} ${t("delivery.fromYou")}` : ""}
        </p>
        <MapActions lat={lat} lng={lng} directionsHref={directionsHref(seller)} labels={{ directions: t("delivery.directions"), larger: t("delivery.larger") }} />
      </div>
    </div>
  );
}

export default function Delivery({ ctx, flush = false }) {
  const seller = ctx?.seller;
  if (!seller) return null;
  const rows = deliveryRows({ seller, item: ctx.item, store: ctx.store === true });
  if (seller.name && ctx.item) {
    rows.unshift({ key: "services", ring: faCheck, label: t("delivery.services"), value: `${t(isServiceItem(ctx.item) ? "delivery.providedBy" : "delivery.fulfilledBy")} ${seller.name}` });
  }

  return (
    <section className={styles.root} data-card={flush ? undefined : ""} data-flush={flush ? "" : undefined} {...(flush ? { "aria-label": t("delivery.heading") } : { "aria-labelledby": "delivery-title" })}>
      {!flush && <h2 id="delivery-title" className={styles.title}>{t("delivery.title")}</h2>}
      <dl className={styles.list}>
        {rows.map((r) => (
          <div key={r.key} className={styles.row} data-row={r.key} data-none={r.none ? "" : undefined} data-list={r.countries ? "" : undefined}>
            {r.ring ? (

              <span className={`${styles.icon} ${styles.ring}`} aria-hidden="true"><FontAwesomeIcon icon={r.ring} /></span>

            ) : (

              <FontAwesomeIcon icon={r.icon} className={styles.icon} aria-hidden="true" />

            )}
            <dt className={styles.label}>{r.label}</dt>
            <dd className={styles.value}>
              {r.countries ? <Countries codes={r.countries} /> : r.value}
              {r.except?.length > 0 && <span className={styles.sub}>{t("ship.except")} {r.except.map(countryName).join(", ")}</span>}
              {r.note && <span className={styles.sub}>{r.note}</span>}
            </dd>
          </div>
        ))}
      </dl>
      {!flush && <Where seller={seller} business={ctx.business} distanceKm={ctx.distanceKm} />}
    </section>
  );
}

const chipText = (r) => {
  if (r.key === "delivery") return r.none ? t("delivery.noneChip") : t("delivery.availableChip");
  if (r.key === "pickup") return `${t("delivery.pickup")} · ${r.value}`;
  if (r.none) return t("ship.noneChip");
  if (r.countries) return `${t("ship.overseas")} · ${r.countries.length === 1 ? countryName(r.countries[0]) : `${r.countries.length} ${t("ship.countries")}`}`;
  return `${t("ship.overseas")} · ${r.value}`;
};

export function FulfilmentChips({ ctx }) {
  const seller = ctx?.seller;
  if (!seller) return null;
  const rows = deliveryRows({ seller, item: ctx.item, store: ctx.store === true });
  return (
    <ul className={styles.chips} aria-label={t("delivery.heading")}>
      {rows.map((r) => (
        <li key={r.key} className={styles.chip} data-row={r.key} data-none={r.none ? "" : undefined}>
          <FontAwesomeIcon icon={r.icon ?? r.ring} className={styles.chipIcon} aria-hidden="true" />
          {chipText(r)}
        </li>
      ))}
    </ul>
  );
}
