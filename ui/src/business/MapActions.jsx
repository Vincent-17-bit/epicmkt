import { faLocationArrow, faUpRightFromSquare } from "@fortawesome/free-solid-svg-icons";
import { actionProps, isPreview } from "../preview.js";
import Button from "../components/Button.jsx";
import { largerMapHref } from "./groupServices.js";
import styles from "./MapActions.module.css";

const external = { target: "_blank", rel: "noopener noreferrer" };

/** The two buttons under every shop map: turn-by-turn directions, and the full map. */
export default function MapActions({ lat, lng, directionsHref, labels = {}, mode = "live", onDirections, onLarger }) {
  const act = actionProps(isPreview(mode));
  return (
    <div className={styles.row}>
      <Button as="a" variant="secondary" icon={faLocationArrow} className={styles.btn} {...act.link(directionsHref, onDirections, external)}>
        {labels.directions ?? "Directions"}
      </Button>
      <Button as="a" variant="secondary" icon={faUpRightFromSquare} className={styles.btn} {...act.link(largerMapHref(lat, lng), onLarger, external)}>
        {labels.larger ?? "View larger map"}
      </Button>
    </div>
  );
}
