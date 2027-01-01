import { useEffect, useState } from "react";
import styles from "./RotatingHint.module.css";

export const HINTS = ["flash sales", "muffins", "samsung a16", "earbuds", "new arrivals", "trending", "rising", "barbershops", "water refill", "sneakers", "iphone 13", "school shoes"];
const EVERY = 3200;

export default function RotatingHint({ className = "" }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setAt((n) => (n + 1) % HINTS.length), EVERY);
    return () => clearInterval(id);
  }, []);
  return (
    <span className={`${styles.hint} ${className}`} aria-hidden="true">
      Search
      <span className={styles.slot}>
        <span key={at} className={styles.word}>
          “{HINTS[at]}”
        </span>
      </span>
    </span>
  );
}
