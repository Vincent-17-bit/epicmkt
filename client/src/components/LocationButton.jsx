import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLocationDot } from "@fortawesome/free-solid-svg-icons";
import { useGeoStore } from "../stores/geo.js";
import styles from "./LocationButton.module.css";

// The short name shown in the header. Never coordinates.
export function locationLabel({ status, source, town, place }) {
  if (status === "asking") return "Locating…";
  if (status === "granted") return source === "town" && town ? town : place || "Near you";
  return "Set location";
}

// Always in the header, so the location can be seen, changed or reset from any page in one tap.
export default function LocationButton({ variant = "pill" }) {
  const status = useGeoStore((s) => s.status);
  const source = useGeoStore((s) => s.source);
  const town = useGeoStore((s) => s.town);
  const place = useGeoStore((s) => s.place);
  const request = useGeoStore((s) => s.request);
  const label = locationLabel({ status, source, town, place });
  const set = status === "granted";

  return (
    <button
      type="button"
      className={variant === "strip" ? styles.strip : styles.btn}
      data-set={set}
      aria-label={set ? `Location: ${label}. Change` : label}
      onClick={request}
    >
      <FontAwesomeIcon icon={faLocationDot} className={styles.icon} aria-hidden="true" />
      <span className={variant === "strip" ? styles.stripLabel : styles.label}>{variant === "strip" && !set ? "Set your location to see what is near you" : label}</span>
    </button>
  );
}
