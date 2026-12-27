import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import styles from "./InfoBlocks.module.css";

/** A titled section of an information page: small label, heading, optional lead line, then its content. */
export function InfoSection({ id, eyebrow, title, lead, children }) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section id={id} className={styles.section} aria-labelledby={headingId}>
      <div className={styles.head}>
        {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
        <h2 id={headingId} className={styles.heading}>
          {title}
        </h2>
        {lead && <p className={styles.lead}>{lead}</p>}
      </div>
      {children}
    </section>
  );
}

export const Prose = ({ children }) => <div className={styles.prose}>{children}</div>;

/** A grid of small cards, each with an icon, a title and a line of text (and optionally a link). */
export function CardGrid({ items }) {
  return (
    <ul className={styles.grid}>
      {items.map((item) => (
        <li key={item.title}>
          <div className={styles.card}>
            <span className={styles.cardIcon} aria-hidden="true">
              <FontAwesomeIcon icon={item.icon} />
            </span>
            <h3 className={styles.cardTitle}>{item.title}</h3>
            <p className={styles.cardText}>{item.text}</p>
            {item.to && (
              <Link to={item.to} className={styles.cardLink}>
                {item.cta}
              </Link>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Numbered steps. */
export function Steps({ items }) {
  return (
    <ol className={styles.steps}>
      {items.map((item) => (
        <li key={item.title} className={styles.step}>
          <h3 className={styles.cardTitle}>{item.title}</h3>
          <p className={styles.cardText}>{item.text}</p>
        </li>
      ))}
    </ol>
  );
}

/** Two side-by-side panels (they stack on a phone). `accent` fills one with the brand colour. */
export function Split({ children }) {
  return <div className={styles.split}>{children}</div>;
}

export function Panel({ title, text, points, accent = false, children }) {
  return (
    <div className={`${styles.panel} ${accent ? styles.panelAccent : ""}`}>
      <h3 className={styles.cardTitle}>{title}</h3>
      {text && <p className={styles.cardText}>{text}</p>}
      {points && (
        <ul className={styles.ticks}>
          {points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {children}
    </div>
  );
}

/** A closing call to action. */
export function Cta({ title, text, children }) {
  return (
    <section className={styles.cta} aria-label={title}>
      <h2 className={styles.heading}>{title}</h2>
      {text && <p className={styles.lead}>{text}</p>}
      <div className={styles.ctaActions}>{children}</div>
    </section>
  );
}
