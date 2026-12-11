import { fulfilmentOf } from "@epicmkt/shared";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLocationDot, faPlaneDeparture, faTruckFast } from "@fortawesome/free-solid-svg-icons";
import styles from "./FulfilmentIcons.module.css";

const ICONS = { delivery: faTruckFast, overseas: faPlaneDeparture, pickup: faLocationDot };

export const FULFILMENT_LABELS = {
  group: "Ways to get it",
  delivery: "Local delivery",
  overseas: "Ships overseas",
  pickup: "Pickup"
};

/**
 * The ways a buyer can get an item, as icons only: a truck (local dispatch), a plane (overseas), a pin (pickup). A pickup-only item
 * shows just the pin. Each icon carries its words for screen readers and as a tooltip, so nothing depends on colour or on guessing.
 * Draws nothing when the shop's setting did not reach the card (see fulfilmentOf).
 */
export default function FulfilmentIcons({ business, item, labels = FULFILMENT_LABELS, className = "" }) {
  const ways = fulfilmentOf({ business, item });
  if (ways.length === 0) return null;
  const text = { ...FULFILMENT_LABELS, ...labels };
  return (
    <span className={`${styles.row} ${className}`} role="group" aria-label={text.group} data-fulfilment={ways.join(" ")}>
      {ways.map((way) => (
        <span key={way} className={styles.icon} data-way={way} title={text[way]} role="img" aria-label={text[way]}>
          <FontAwesomeIcon icon={ICONS[way]} aria-hidden="true" />
        </span>
      ))}
    </span>
  );
}
