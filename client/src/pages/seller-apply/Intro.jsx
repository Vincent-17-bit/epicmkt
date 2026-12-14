import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleCheck, faClock } from "@fortawesome/free-solid-svg-icons";
import { APPLY_STEPS as HOW, HAVE_READY as BEFORE } from "./howToApply.js";
import styles from "./intro.module.css";

export default function Intro() {
  return (
    <section className={styles.intro} aria-labelledby="intro-title">
      <div className={styles.hero}>
        <p className={styles.eyebrow}>
          <FontAwesomeIcon icon={faClock} /> About 3 minutes. Saved as you go.
        </p>
        <h1 id="intro-title">Put your business in front of customers near you</h1>
        <p className={styles.short}>Free to apply. You pay only after we approve you.</p>
        <p className={styles.long}>
          EpicMKT is a directory of local businesses around the world. Customers find you and contact you by call, WhatsApp or directions. You pay a simple monthly listing fee and keep every sale.
        </p>
      </div>
      <ol className={styles.how} aria-label="How it works">
        {HOW.map((h, i) => (
          <li key={h.title}>
            <span className={styles.icon}>
              <FontAwesomeIcon icon={h.icon} />
            </span>
            <strong>
              {i + 1}. {h.title}
            </strong>
            <span>{h.text}</span>
          </li>
        ))}
      </ol>
      <details className={styles.before}>
        <summary>Have these ready</summary>
        <ul>
          {BEFORE.map((b) => (
            <li key={b}>
              <FontAwesomeIcon icon={faCircleCheck} />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
