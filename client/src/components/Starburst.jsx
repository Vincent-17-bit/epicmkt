import { discountBadge } from "../lib/flash.js";
import styles from "./Starburst.module.css";

export default function Starburst({ discount, currency, className = "" }) {
  const badge = discountBadge(discount, currency);
  return (
    <span className={`${styles.burst} ${styles[badge.kind]} ${className}`} aria-hidden="true">
      <span className={styles.text}>{badge.text}</span>
    </span>
  );
}
