import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronLeft, faChevronRight } from "@fortawesome/free-solid-svg-icons";
import styles from "./EdgeArrows.module.css";

/**
 * The previous and next tabs of every scrolling row on the home page. Put them inside a `position: relative` box as wide as the
 * page content, so the tabs of all rows line up. Each one shows only while there is something to scroll to on its side, and
 * neither shows on a phone, where the row is swiped.
 */
export default function EdgeArrows({ atStart, atEnd, onPrev, onNext, prevLabel, nextLabel, controls, tabIndex }) {
  return (
    <>
      <button type="button" className={`${styles.arrow} ${styles.prev}`} onClick={onPrev} disabled={atStart} aria-label={prevLabel} aria-controls={controls} tabIndex={tabIndex}>
        <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
      </button>
      <button type="button" className={`${styles.arrow} ${styles.next}`} onClick={onNext} disabled={atEnd} aria-label={nextLabel} aria-controls={controls} tabIndex={tabIndex}>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
      </button>
    </>
  );
}
