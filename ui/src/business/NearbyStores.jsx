import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faStore } from "@fortawesome/free-solid-svg-icons";
import { formatDistance } from "@epicmkt/shared";
import { actionProps, isPreview } from "../preview.js";
import styles from "./NearbyStores.module.css";

export default function NearbyStores({ name, stores, mode = "live", onOpen }) {
  const act = actionProps(isPreview(mode));
  if (!stores?.length) return null;

  return (
    <section className={styles.nearby} id="nearby" aria-label={`Stores near ${name}`}>
      <h2 className={styles.h2}>Stores near {name}</h2>
      <ul className={styles.row}>
        {stores.map((s) => (
          <li key={s.id} className={styles.item}>
            <a
              className={styles.card}
              {...act.link(`/b/${encodeURIComponent(s.slug)}`, (e) => {
                if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                onOpen(s);
              })}
            >
              <span className={styles.logo}>
                {s.logoUrl ? <img src={s.logoUrl} alt="" className={styles.logoImg} loading="lazy" decoding="async" /> : <FontAwesomeIcon icon={faStore} />}
              </span>
              <span className={styles.name}>{s.name}</span>
              {s.distanceKm != null && <span className={styles.km}>{formatDistance(s.distanceKm)}</span>}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
