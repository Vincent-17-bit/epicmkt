import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faGift } from "@fortawesome/free-solid-svg-icons";
import styles from "./Season.module.css";

/** The shop's free gift under a card: what you get, and when it applies. Nothing when the shop set no gift. */
export default function GiftStrip({ giftTitle, giftNote }) {
  if (!giftTitle) return null;
  return (
    <p className={styles.gift} data-testid="gift-strip">
      <FontAwesomeIcon icon={faGift} className={styles.giftIcon} aria-hidden="true" />
      <span>
        {giftNote ? <em>{giftNote}</em> : null}
        <strong>{giftTitle}</strong>
      </span>
    </p>
  );
}
