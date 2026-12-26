import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight, faBolt, faFire } from "@fortawesome/free-solid-svg-icons";
import Scroller from "./Scroller.jsx";
import styles from "./FeaturedRows.module.css";

const HINTS = {
  new: "Just added to this store",
  latest: "The newest in this store",
  popular: "Most viewed by shoppers"
};

/**
 * The rows above a store's product list: New arrivals (or Latest products) and Popular. Each one is its own panel with a
 * heading, a short line, a See all button and a row of small cards that scrolls with the arrows. Both look the same;
 * only the accent colour differs.
 */
export default function FeaturedRows({ rows, renderCard, onSeeAll, disabled, arrivalLabel = "New arrival" }) {
  if (!rows.length) return null;
  return (
    <div className={styles.rows} data-featured="">
      {rows.map((row) => {
        const fresh = row.id === "new" || row.id === "latest";
        return (
          <section key={row.id} className={styles.row} data-row={row.id} data-tone={fresh ? "new" : "popular"} aria-labelledby={`featured-${row.id}`}>
            <header className={styles.head}>
              <span className={styles.badge} aria-hidden="true">
                <FontAwesomeIcon icon={fresh ? faBolt : faFire} />
              </span>
              <div className={styles.heading}>
                <h3 id={`featured-${row.id}`} className={styles.title}>{row.title}</h3>
                <p className={styles.hint}>{HINTS[row.id]}</p>
              </div>
              {onSeeAll && (
                <button type="button" className={styles.seeAll} disabled={disabled} onClick={() => onSeeAll(row.id)}>
                  See all
                  <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" />
                </button>
              )}
            </header>
            <Scroller label={row.title.toLowerCase()}>
              {row.items.map((svc) => (
                <div key={svc.id} className={styles.slot}>{renderCard(svc, row.id === "new" ? { ribbon: arrivalLabel, minimal: true, save: false } : { minimal: true })}</div>
              ))}
            </Scroller>
          </section>
        );
      })}
    </div>
  );
}
