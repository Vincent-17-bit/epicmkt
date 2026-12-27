import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Container } from "@epicmkt/ui";
import PageBreadcrumbs from "../layout/PageBreadcrumbs.jsx";
import styles from "./InfoPage.module.css";

/**
 * An information page: a tinted hero (small label with icon, title, intro, optional buttons), then the page's sections.
 * `narrow` keeps the body to a reading column for pages that are mostly one form or a few lines.
 */
export default function InfoPage({ title, intro, eyebrow, icon, actions, narrow = false, children }) {
  return (
    <>
      <header className={styles.hero}>
        <Container className={styles.heroInner}>
          <PageBreadcrumbs />
          {eyebrow && (
            <span className={styles.badge}>
              {icon && (
                <span className={styles.badgeIcon} aria-hidden="true">
                  <FontAwesomeIcon icon={icon} />
                </span>
              )}
              {eyebrow}
            </span>
          )}
          <h1 className={styles.title}>{title}</h1>
          {intro && <p className={styles.intro}>{intro}</p>}
          {actions && <div className={styles.actions}>{actions}</div>}
        </Container>
      </header>
      <Container className={styles.page}>
        <div className={`${styles.body} ${narrow ? styles.narrow : ""}`}>{children}</div>
      </Container>
    </>
  );
}
