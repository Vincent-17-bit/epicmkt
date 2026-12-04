import { isPreview } from "../preview.js";
import MapActions from "./MapActions.jsx";
import BusinessSection from "./BusinessSection.jsx";
import ShopMap from "./ShopMap.jsx";
import styles from "./Location.module.css";

export default function Location({ name, lat, lng, directionsHref, mode = "live", onDirections }) {
  const preview = isPreview(mode);

  return (
    <BusinessSection title="Location" id="location">
      {preview ? (
        <div {...{ inert: "" }}>
          <ShopMap name={name} lat={lat} lng={lng} mode={mode} className={styles.mapBox} />
        </div>
      ) : (
        <ShopMap name={name} lat={lat} lng={lng} mode={mode} className={styles.mapBox} />
      )}
      <MapActions lat={lat} lng={lng} directionsHref={directionsHref} mode={mode} onDirections={onDirections} />
    </BusinessSection>
  );
}
