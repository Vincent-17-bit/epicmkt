import LocationButton from "./LocationButton.jsx";
import styles from "./LocationStrip.module.css";

// A phone's location, in the flow right under the header (it scrolls away with the page, like the "deliver to" line of a big shop's phone site).
// On a wide screen the same button sits in the header next to the logo instead, and this is not shown.
export default function LocationStrip() {
  return (
    <div className={styles.wrap} data-testid="location-strip">
      <LocationButton variant="strip" />
    </div>
  );
}
