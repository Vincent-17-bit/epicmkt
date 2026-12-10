import LocationButton from "./LocationButton.jsx";
import CurrencySwitcher from "./CurrencySwitcher.jsx";
import styles from "./LocationStrip.module.css";

// A phone's location and currency, in the flow right under the header (it scrolls away with the page, like the "deliver to" line of a big shop's
// phone site): the location on the left, the small currency chip on the right. On a wide screen both sit in the header instead.
export default function LocationStrip() {
  return (
    <div className={styles.wrap} data-testid="location-strip">
      <div className={styles.loc}>
        <LocationButton variant="strip" />
      </div>
      <CurrencySwitcher compact />
    </div>
  );
}
