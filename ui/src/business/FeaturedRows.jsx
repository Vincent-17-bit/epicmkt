import StoreCard from "./StoreCard.jsx";
import styles from "./FeaturedRows.module.css";

export default function FeaturedRows({ rows, isNew, preview, act, onOpen, labels, renderSave, newLabel }) {
  if (!rows.length) return null;
  return (
    <div className={styles.rows} data-featured="">
      {rows.map((row) => (
        <section key={row.id} className={styles.row} aria-labelledby={`featured-${row.id}`}>
          <h3 id={`featured-${row.id}`} className={styles.title}>{row.title}</h3>
          <ul className={styles.track}>
            {row.items.map((svc) => (
              <li key={svc.id} className={styles.slot}>
                <StoreCard svc={svc} fresh={isNew(svc)} preview={preview} act={act} onOpen={onOpen} labels={labels} save={renderSave && !preview ? renderSave(svc) : null} newLabel={newLabel} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
