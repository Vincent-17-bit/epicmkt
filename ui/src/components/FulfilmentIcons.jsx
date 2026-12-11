import { fulfilmentOf } from "@epicmkt/shared";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLocationDot, faPlaneDeparture, faTruckFast } from "@fortawesome/free-solid-svg-icons";
import styles from "./FulfilmentIcons.module.css";

const ICONS = { delivery: faTruckFast, overseas: faPlaneDeparture, pickup: faLocationDot };

export const FULFILMENT_LABELS = {
  group: "Ways to get it",
  delivery: "Local dispatch",
  overseas: "Ships overseas",
  pickup: "Pickup",
  // The shorter words used beside the "+N" chip on a narrow phone card, where the full words would not fit
  deliveryShort: "Dispatch",
  overseasShort: "Overseas",
  pickupShort: "Pickup"
};

/**
 * How a buyer can get an item, as a line under the store name. truck = local dispatch, plane = overseas, pin = pickup.
 * The first way always carries its words, so the line never reads as a row of unlabelled icons. Beside it, by card width
 * (container queries, see the css): a narrow phone card adds a "+N" chip; a medium card adds the rest as icons; a wide card
 * spells every way out. The words of every way are always in the page for screen readers. Draws nothing when the shop's setting
 * did not reach the card (see fulfilmentOf).
 */
export default function FulfilmentIcons({ business, item, labels = FULFILMENT_LABELS, className = "" }) {
  const ways = fulfilmentOf({ business, item });
  if (ways.length === 0) return null;
  const text = { ...FULFILMENT_LABELS, ...labels };
  return (
    <span className={`${styles.row} ${className}`} role="group" aria-label={text.group} data-count={ways.length} data-fulfilment={ways.join(" ")}>
      {ways.map((way) => (
        <span key={way} className={styles.way} data-way={way} title={text[way]}>
          <FontAwesomeIcon icon={ICONS[way]} aria-hidden="true" className={styles.glyph} />
          <span className={styles.label}>
            <span className={styles.full}>{text[way]}</span>
            <span className={styles.short} aria-hidden="true">{text[`${way}Short`]}</span>
          </span>
        </span>
      ))}
      {ways.length > 1 && <span className={styles.more} aria-hidden="true">+{ways.length - 1}</span>}
    </span>
  );
}
