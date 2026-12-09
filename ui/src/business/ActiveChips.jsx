import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faXmark } from "@fortawesome/free-solid-svg-icons";
import styles from "./ActiveChips.module.css";

export default function ActiveChips({ chips, onRemove, onClearAll, disabled }) {
  if (!chips.length) return null;
  return (
    <ul className={styles.chips} aria-label="Applied filters">
      {chips.map((chip) => (
        <li key={`${chip.kind}-${chip.value}`}>
          <button type="button" className={styles.chip} disabled={disabled} aria-label={`Remove filter: ${chip.label}`} onClick={() => onRemove(chip)}>
            <span>{chip.label}</span>
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
          </button>
        </li>
      ))}
      <li>
        <button type="button" className={styles.clear} disabled={disabled} onClick={onClearAll}>Clear all</button>
      </li>
    </ul>
  );
}
