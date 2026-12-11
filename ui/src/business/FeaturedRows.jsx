import Scroller from "./Scroller.jsx";
import styles from "./FeaturedRows.module.css";

function ArrivalsTile({ onSeeAll, disabled, title, hint, action }) {
  const face = (
    <>
      <svg className={styles.ribbonArt} viewBox="0 0 120 56" aria-hidden="true" focusable="false">
        <polygon points="0,10 120,10 108,28 120,46 0,46 12,28" fill="#111111" />
        <text x="60" y="33" textAnchor="middle" fontSize="15" fontWeight="800" fill="#ffffff" letterSpacing="1">NEW</text>
      </svg>
      <span className={styles.tileTitle}>{title}</span>
      <span className={styles.tileHint}>{hint}</span>
      {onSeeAll && <span className={styles.tileAction}>{action}</span>}
    </>
  );
  return onSeeAll ? (
    <button type="button" data-tile="" className={styles.tile} disabled={disabled} onClick={onSeeAll}>{face}</button>
  ) : (
    <div className={styles.tile}>{face}</div>
  );
}

export default function FeaturedRows({ rows, renderCard, onSeeAll, disabled, arrivalLabel = "New arrival" }) {
  if (!rows.length) return null;
  return (
    <div className={styles.rows} data-featured="">
      {rows.map((row) => {
        const fresh = row.id === "new";
        const strip = fresh || row.id === "latest";
        return (
          <section key={row.id} className={`${styles.row} ${strip ? styles.stripRow : ""}`} data-row={row.id} aria-labelledby={`featured-${row.id}`}>
            <h3 id={`featured-${row.id}`} className={strip ? styles.hidden : styles.title}>{row.title}</h3>
            <div className={strip ? styles.stripBody : styles.normal}>
              {strip && <ArrivalsTile onSeeAll={() => onSeeAll?.(row.id)} disabled={disabled} title={row.title} hint={fresh ? "Just added to this store" : "The newest in this store"} action="See all" />}
              <Scroller label={row.title.toLowerCase()}>
                {row.items.map((svc) => (
                  <div key={svc.id} className={styles.slot}>{renderCard(svc, strip ? { ribbon: arrivalLabel, compact: true } : {})}</div>
                ))}
              </Scroller>
            </div>
          </section>
        );
      })}
    </div>
  );
}
