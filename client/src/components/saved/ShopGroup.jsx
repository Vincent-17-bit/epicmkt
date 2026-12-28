import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleCheck, faLocationArrow, faPhone, faTrashCan } from "@fortawesome/free-solid-svg-icons";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { directionsLink, formatDate, formatDistance, formatKes, formatTime, distanceKm, telLink, whatsappLink } from "@epicmkt/shared";
import { resizedUrl } from "@epicmkt/ui";
import { logContactEvent, logEvent } from "../../api/index.js";
import { listMessage } from "../../lib/itemView.js";
import DeliveryBox from "./DeliveryBox.jsx";
import ShipBox from "./ShipBox.jsx";
import { savedList } from "../../lib/savedList.js";
import { useSaved } from "../../stores/saved.js";
import { useGeoStore } from "../../stores/geo.js";
import { t } from "../../i18n/index.js";
import { external } from "../item/links.js";
import { fill, groupDelivery, sendable } from "./model.js";
import SavedLine from "./SavedLine.jsx";
import SendSheet from "../share/SendSheet.jsx";
import { pictureMode } from "../../lib/orderCard.js";
import { useSaveActions } from "./useSave.js";
import styles from "./ShopGroup.module.css";

const FIRST = 4;

// "Sent today, 7:51 pm" or "Sent 25 Oct": in the viewer's zone, through the shared formatters (never toLocale...String with no zone).
const sentText = (at) => {
  const same = formatDate(at) === formatDate(Date.now());
  return same ? fill("saved.sentAt", { time: formatTime(at) }) : fill("saved.sentOn", { date: formatDate(at, { year: undefined }) });
};

// One shop's box: its head, the lines that can be ordered (the first four, then "Show N more"), its subtotal and the one button that sends the whole
// list. A line that cannot be bought is not here: the Unavailable section at the bottom of the list holds it.
// The item's page as a full address, so the shop can open the exact product and option. Without one (an item that has no page) there is no link.
const pageLink = (href) => {
  if (!href) return null;
  try {
    return new URL(href, import.meta.env?.VITE_SITE_URL || window.location.origin).href;
  } catch {
    return null;
  }
};

export default function ShopGroup({ group, index = 0, loading, goTo }) {
  const uid = useId();
  const { removeLines } = useSaveActions();
  const [all, setAll] = useState(false);
  const exact = useGeoStore((s) => s.exact);
  const sentAt = useSaved((s) => s.sentAt[group.businessId] ?? 0);
  const { shop } = group;
  const shown = all ? group.buyable : group.buyable.slice(0, FIRST);
  const hidden = group.buyable.length - shown.length;
  const lat = Number(shop?.lat);
  const lng = Number(shop?.lng);
  const hasPin = Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
  const km = exact && hasPin ? distanceKm(exact, { lat, lng }) : null;
  const lines = sendable(group);
  const delivery = groupDelivery(lines, shop);
  const whatsapp = shop?.whatsapp || shop?.phone; // a shop with no WhatsApp number is reached on its phone number
  const messageLines = lines.map((l) => ({ link: pageLink(l.href), name: l.name, optionLabel: l.optionLabel, qty: l.qty, measure: l.mode === "measure", unitLabel: l.unitLabel ?? l.entry.snap?.measure?.unit ?? null, counted: Boolean(l.rules), countWord: l.priceUnit, total: l.total, service: l.service, status: l.status }));
  const href = whatsapp && lines.length ? whatsappLink(whatsapp, listMessage({ business: shop, lines: messageLines })) : null;

  // A direct chat draws one photo only; with several items the picture screen carries every one of them.
  const [picture, setPicture] = useState(false);
  const onSend = () => {
    const services = lines.filter((l) => l.service).length;
    for (const l of lines) logContactEvent({ businessId: group.businessId, itemId: l.itemId ?? l.entry.itemId, type: "whatsapp" });
    logEvent("saved_send", { businessId: group.businessId, lines: lines.length, services });
    // Sending never removes anything: it only notes when this shop was last sent its list.
    savedList().markSent(group.businessId);
  };
  const onCall = () => logContactEvent({ businessId: group.businessId, itemId: lines[0]?.itemId ?? lines[0]?.entry.itemId, type: "call" });
  // Open or Closed, nothing longer: the shop's own hours are one tap away on its page (the full line is the tooltip).
  const status = shop ? (shop.isOpen ? t("saved.open") : t("saved.closed")) : "";
  const visit = (e) => {
    e.preventDefault();
    goTo(`/b/${encodeURIComponent(group.slug)}`);
  };

  return (
    <section className={styles.box} aria-labelledby={`${uid}-h`} data-testid="saved-shop" style={{ "--i": Math.min(index, 6) }}>
      <header className={styles.head}>
        <span className={styles.logo} aria-hidden="true">
          {shop?.logo ? <img src={resizedUrl(shop.logo, 64)} width={32} height={32} alt="" loading="lazy" decoding="async" className={styles.logoImg} /> : group.name.slice(0, 1).toUpperCase()}
        </span>
        <div className={styles.who}>
          <h3 id={`${uid}-h`} className={styles.name}>
            {group.slug ? (
              <Link to={`/b/${group.slug}`} className={styles.nameLink} onClick={visit}>
                {group.name}
              </Link>
            ) : (
              group.name
            )}
            {shop?.verified && <FontAwesomeIcon icon={faCircleCheck} className={styles.verified} title="Verified" aria-label="Verified" />}
          </h3>
          <p className={styles.meta}>
            <span className={styles.status} data-open={shop?.isOpen ? "true" : "false"} title={!shop?.isOpen ? shop?.statusLine || undefined : undefined}>{status}</span>
            {Number.isFinite(km) && <span className={styles.dot}>{formatDistance(km)}</span>}
          </p>
        </div>
        <button
          type="button"
          className={styles.trash}
          aria-label={fill("saved.removeShop", { name: group.name })}
          title={t("saved.removeShopShort")}
          onClick={() => removeLines(group.buyable.map((l) => l.key), { detail: group.name })}
        >
          <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
        </button>
      </header>

      <ul className={styles.lines}>
        {shown.map((line) => (
          <SavedLine key={line.key} line={line} loading={loading} goTo={goTo} />
        ))}
      </ul>
      {(hidden > 0 || all) && group.buyable.length > FIRST && (
        <button type="button" className={styles.more} onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? t("saved.showFewer") : fill("saved.showMore", { n: String(hidden) })}
        </button>
      )}

      {href && lines.length > 1 && pictureMode() && (
        <button type="button" className={styles.photos} onClick={() => setPicture(true)}>Send all photos</button>
      )}

      {picture && (
        <SendSheet
          shop={group.name}
          whatsapp={whatsapp}
          greeting={`Hi ${group.name}, I'd like to ${lines.every((l) => l.service) ? "book" : "order"}:`}
          total={group.priced > 0 ? formatKes(group.subtotal) : ""}
          rows={lines.map((l) => ({
            name: l.name,
            image: l.image ? resizedUrl(l.image, 480) : null,
            specs: l.specs?.length ? l.specs : l.optionLabel ? [{ label: "Option", value: l.optionLabel }] : [],
            amount: l.mode === "measure" ? `${l.qty} ${l.unitLabel ?? ""}` : `Qty ${l.qty}`,
            price: l.total !== null ? formatKes(l.total) : "Ask price"
          }))}
          onSent={onSend}
          onClose={() => setPicture(false)}
        />
      )}

      <footer className={styles.foot}>
        <DeliveryBox delivery={delivery} />
        <ShipBox shop={shop} items={group.lines.filter((l) => l.status !== "unavailable")} />
        {(group.priced > 0 || sentAt > 0) && (
          <div className={styles.totals}>
            {group.priced > 0 && (
              <p className={styles.subtotal}>
                <span>{t("saved.subtotalLabel")}</span>{" "}
                <strong>{formatKes(group.subtotal)}</strong>
              </p>
            )}
            {sentAt > 0 && <p className={styles.note}>{sentText(sentAt)}</p>}
          </div>
        )}
        <div className={styles.actions}>
          {href && shop?.phone && (
            <a href={telLink(shop.phone)} className={styles.icon} aria-label={t("saved.call")} title={t("saved.call")} onClick={onCall}>
              <FontAwesomeIcon icon={faPhone} aria-hidden="true" />
            </a>
          )}
          {hasPin && (
            <a href={directionsLink(lat, lng)} {...external} className={styles.icon} aria-label={t("saved.directions")} title={t("saved.directions")}>
              <FontAwesomeIcon icon={faLocationArrow} aria-hidden="true" />
            </a>
          )}
          {href ? (
            <a href={href} {...external} className={styles.send} onClick={onSend} data-testid="saved-send" aria-label={t("saved.sendLong")}>
              <FontAwesomeIcon icon={faWhatsapp} aria-hidden="true" />
              <span>{t("saved.send")}</span>
            </a>
          ) : shop?.phone ? (
            <a href={telLink(shop.phone)} className={`${styles.send} ${styles.callMain}`} onClick={onCall}>
              <FontAwesomeIcon icon={faPhone} aria-hidden="true" />
              <span>{t("saved.call")}</span>
            </a>
          ) : null}
        </div>
      </footer>
    </section>
  );
}
