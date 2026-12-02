import { useEffect, useId, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleCheck, faCircleExclamation, faCircleQuestion, faClock, faLocationDot, faStore, faTruck } from "@fortawesome/free-solid-svg-icons";

import { t } from "../../i18n/index.js";
import { useGeoStore } from "../../stores/geo.js";
import { useDeliveryChoice } from "../../stores/deliveryChoice.js";
import { useDeliveryQuote } from "../../lib/useDeliveryQuote.js";
import styles from "./Delivery.module.css";

const fill = (key, values) => Object.entries(values).reduce((text, [k, v]) => text.replace(`{${k}}`, v), t(key));
const kes = (n) => Number(n).toLocaleString("en-KE", { maximumFractionDigits: 2 });
const km = (n) => (n < 10 ? String(Math.round(n * 10) / 10) : String(Math.round(n)));

export const directionsHref = (seller) =>
  Number.isFinite(Number(seller?.lat)) && Number.isFinite(Number(seller?.lng)) && seller.lat != null && seller.lng != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${seller.lat},${seller.lng}`
    : null;

/**
 * The "Delivery" row near the price. The item's own setting decides when the seller set one (migration 0138: its own fee, area and time,
 * or pickup only); otherwise the shop's (shared deliveryInfo). State is carried by words and an icon, never colour alone. The browser is
 * asked for a position only when the buyer taps "Use my location".
 */
export default function Delivery({ ctx }) {
  const seller = ctx?.seller;
  const geo = useGeoStore();
  const uid = useId();
  const live = useRef(null);
  const [announce, setAnnounce] = useState("");
  const own = ctx?.item?.deliveryOverride ?? null;
  const subtotal = useDeliveryChoice((st) => st.subtotal);
  const chosen = useDeliveryChoice((st) => (seller ? st.choice[seller.id] ?? null : null));
  const setChoice = useDeliveryChoice((st) => st.setChoice);
  const { info, reach, quote } = useDeliveryQuote({ seller, own, subtotal });
  const status = reach?.status ?? "none";

  // Tell a screen reader when the answer changes after the buyer shares or changes a location (not on first render).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (status === "inside") setAnnounce(t("delivery.live.inside"));
    else if (status === "outside") setAnnounce(t("delivery.live.outside"));
  }, [status, geo.coords?.lat, geo.coords?.lng]);

  // No `delivery` object at all means this page has no delivery data (an old payload): show nothing rather than guess "No delivery",
  // unless the item has its own setting.
  if (!seller || !info || (!own && (!seller.delivery || typeof seller.delivery !== "object"))) return null;

  const shopArea = seller.area || seller.townName || seller.town || "";
  const href = directionsHref(seller);
  const pickupLine = shopArea ? fill("delivery.pickupAt", { shop: seller.name, area: shopArea }) : fill("delivery.pickupNoArea", { shop: seller.name });

  if (!info.offers) {
    return (
      <section className={styles.root} aria-label={t("delivery.heading")} data-state="none">
        <p className={styles.line}>
          <FontAwesomeIcon icon={faStore} className={styles.iconMuted} aria-hidden="true" />
          <span><strong>{own ? t("delivery.pickupOnly") : t("delivery.none")}</strong></span>
        </p>
        <p className={styles.sub}>{shopArea ? fill("delivery.pickup", { shop: seller.name, area: shopArea }) : fill("delivery.pickupNoArea", { shop: seller.name })}</p>
        {info.notes && <p className={styles.sub}>{info.notes}</p>}
        {href && <a className={styles.link} href={href} target="_blank" rel="noopener noreferrer">{t("delivery.directions")}<span className={styles.sr}> ({seller.name})</span></a>}
      </section>
    );
  }

  const bands = info.source === "item" ? [] : info.bands ?? [];
  const byBand = bands.length > 0;
  const lowest = byBand ? Math.min(...bands.map((b) => b.fee)) : null;
  const money = (n) => (n === 0 ? t("delivery.free") : fill("delivery.fee", { fee: kes(n) }));
  const feeText = byBand
    ? status === "inside" && quote.fee != null ? money(quote.fee) : lowest === 0 ? t("delivery.free") : fill("delivery.fromFee", { fee: kes(lowest) })
    : info.fee === 0 ? t("delivery.free") : info.fee != null ? fill("delivery.fee", { fee: kes(info.fee) }) : t("delivery.available");
  const where = geo.source === "town" ? geo.town : geo.place;
  const fromTown = Boolean(where);
  const away = reach.distanceKm != null ? (fromTown ? fill("delivery.awayTown", { km: km(reach.distanceKm), town: where }) : fill("delivery.away", { km: km(reach.distanceKm) })) : null;
  const icon = status === "inside" ? faCircleCheck : status === "outside" ? faCircleExclamation : faCircleQuestion;
  const insideText = byBand && quote.fee != null ? (quote.fee === 0 ? t("delivery.insideFree") : fill("delivery.insideFee", { fee: kes(quote.fee) })) : t("delivery.inside");
  const outsideText = byBand ? t("delivery.pickupOnlyHere") : t("delivery.outside");
  const headline = status === "inside" ? insideText : status === "outside" ? outsideText : info.radiusKm != null ? t("delivery.unknown") : null;
  const showMin = quote.short > 0 && quote.kind !== "outside";
  const where2 = quote.kind === "delivers";

  return (
    <section className={styles.root} aria-label={t("delivery.heading")} data-state={status}>
      <p className={styles.line}>
        <FontAwesomeIcon icon={faTruck} className={styles.icon} aria-hidden="true" />
        <span><strong className={styles.headline}>{feeText}</strong></span>
      </p>
      <ul className={styles.facts}>
        {info.area && <li><FontAwesomeIcon icon={faLocationDot} className={styles.factIcon} aria-hidden="true" />{fill("delivery.to", { area: info.area })}</li>}
        {info.time && <li><FontAwesomeIcon icon={faClock} className={styles.factIcon} aria-hidden="true" />{fill("delivery.time", { time: info.time })}</li>}
        {byBand ? bands.map((b) => <li key={b.upToKm}>{b.fee === 0 ? fill("delivery.stepFree", { km: km(b.upToKm) }) : fill("delivery.stepFee", { fee: kes(b.fee), km: km(b.upToKm) })}</li>) : info.radiusKm != null && <li>{fill("delivery.radius", { km: km(info.radiusKm) })}</li>}
        {info.minOrder != null && info.minOrder > 0 && <li>{fill("delivery.minOrder", { amount: kes(info.minOrder) })}</li>}
        {info.notes && <li>{info.notes}</li>}
      </ul>
      {info.pickup && (
        <p className={styles.pickup}>
          <FontAwesomeIcon icon={faStore} className={styles.iconMuted} aria-hidden="true" />
          <span>{pickupLine}</span>
          {href && <a className={styles.inlineLink} href={href} target="_blank" rel="noopener noreferrer">{t("delivery.directions")}<span className={styles.sr}> ({seller.name})</span></a>}
        </p>
      )}
      {headline && (
        <p className={styles.reach} data-status={status}>
          <FontAwesomeIcon icon={icon} className={styles.icon} aria-hidden="true" />
          <span>{headline}{away ? ` (${away})` : ""}</span>
        </p>
      )}
      {showMin && <p className={styles.minShort}>{fill("delivery.minShort", { amount: kes(quote.short) })}</p>}
      {where2 && seller?.id && (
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
      {info.radiusKm != null && (
        <div className={styles.actions}>
          {status === "unknown" && !geo.coords && (
            <>
              <button type="button" className={styles.btn} onClick={() => geo.request()}>{t("delivery.useLocation")}</button>
              <button type="button" className={styles.btnQuiet} onClick={() => geo.request()}>{t("delivery.chooseTown")}</button>
            </>
          )}
          {geo.coords && <button type="button" className={styles.btnQuiet} onClick={() => geo.request()}>{t("delivery.changeLocation")}</button>}
        </div>
      )}
      <p ref={live} className={styles.sr} role="status" aria-live="polite">{announce}</p>
    </section>
  );
}
