import { fulfilmentOf } from "@epicmkt/shared";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLocationDot, faPlaneDeparture, faTruckFast } from "@fortawesome/free-solid-svg-icons";
import styles from "./FulfilmentIcons.module.css";

const ICONS = { delivery: faTruckFast, overseas: faPlaneDeparture, pickup: faLocationDot };

export const FULFILMENT_LABELS = {
  group: "Ways to get it",
  delivery: "Local dispatch",
  overseas: "Ships overseas",
  pickup: "Pickup"
};

/**
 * How a buyer can get an item, as a line under the store name: a coloured icon, with its short words when there is room.
 * truck = local dispatch, plane = overseas, pin = pickup. One way always carries its words ("Local dispatch"); two or three
 * show icons only on a narrow phone card and add the words as the card widens (container query, see the css). The words are
 * always in the page for screen readers. Draws nothing when the shop's setting did not reach the card (see fulfilmentOf).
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
          <span className={styles.label}>{text[way]}</span>
        </span>
      ))}
    </span>
  );
}
