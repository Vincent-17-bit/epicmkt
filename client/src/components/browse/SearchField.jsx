import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMagnifyingGlass } from "@fortawesome/free-solid-svg-icons";
import CategoryMenu from "./CategoryMenu.jsx";
import RotatingHint from "./RotatingHint.jsx";
import styles from "./SearchField.module.css";

export default function SearchField({ onOpen, category, onCategory, expanded, inert, fieldRef, buttonRef, className = "" }) {
  return (
    <div ref={fieldRef} className={`${styles.field} ${className}`} inert={inert}>
      <CategoryMenu value={category} onChange={onCategory} />
      <button ref={buttonRef} type="button" className={styles.text} onClick={onOpen} aria-label="Search" aria-haspopup="dialog" aria-expanded={expanded}>
        <RotatingHint />
      </button>
      <button type="button" className={styles.go} onClick={onOpen} aria-label="Search">
        <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
      </button>
    </div>
  );
}
