import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBagShopping, faChevronDown, faMagnifyingGlass, faTrashCan } from "@fortawesome/free-solid-svg-icons";
import { LazyImage, resizedUrl } from "@epicmkt/ui";
import { t } from "../../i18n/index.js";
import { fill } from "./model.js";
import { useSaveActions } from "./useSave.js";
import styles from "./UnavailableSection.module.css";

// Everything in the list that cannot be bought right now, from every shop, in one quiet place at the bottom: a shop that is not on EpicMKT, an
// item taken down, an item that is sold out. Collapsed to one line ("Unavailable 3") unless it is all there is. Each row is just the picture,
// the name, the shop and the price it had; two small buttons: look for something like it, and remove. The saved item is never removed by itself.
export default function UnavailableSection({ lines, startOpen = false, goTo }) {
  const id = useId();
  // Open by itself while it is all there is (that is only known once today's data has arrived, so it follows `startOpen`), until the buyer
  // opens or closes it themselves.
  const [picked, setPicked] = useState(null);
  const open = picked ?? startOpen;
  const { removeLines } = useSaveActions();
  if (!lines.length) return null;
  const go = (e, to) => {
    e.preventDefault();
    goTo(to);
  };
  return (
    <section className={styles.box} data-testid="saved-unavailable" aria-labelledby={`${id}-h`}>
      <header className={styles.head}>
        <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={`${id}-list`} onClick={() => setPicked(!open)}>
          <h3 id={`${id}-h`} className={styles.title}>{t("saved.unavailableTitle")}</h3>
          <span className={styles.count}>{lines.length}</span>
          <FontAwesomeIcon icon={faChevronDown} className={styles.caret} data-open={open ? "true" : "false"} aria-hidden="true" />
        </button>
        <button type="button" className={styles.icon} aria-label={t("saved.clearUnavailable")} title={t("saved.clearUnavailable")} onClick={() => removeLines(lines.map((l) => l.key))}>
          <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
        </button>
      </header>
      {open && (
        <ul id={`${id}-list`} className={styles.list}>
          {lines.map((line) => {
            const similar = `/products?q=${encodeURIComponent(line.name)}`;
            return (
              <li key={line.key} className={styles.row} data-testid="saved-line" data-reason={line.reason}>
                <span className={styles.pic} aria-hidden="true">
                  {line.image ? <LazyImage src={resizedUrl(line.image, 96)} width={48} height={48} alt="" /> : <FontAwesomeIcon icon={faBagShopping} />}
                </span>
                <div className={styles.text}>
                  <p className={styles.name}>
                    {line.link && line.href ? (
                      <Link to={line.href} className={styles.nameLink} onClick={(e) => go(e, line.href)}>{line.name}</Link>
                    ) : (
                      line.name
                    )}
                  </p>
                  <p className={styles.meta}>
                    <span>{line.shopName}</span>
                    {line.chip && <span className={styles.chip} data-tone={line.chip.tone}>{line.chip.text}</span>}
                    {line.was && <s className={styles.was}>{line.was}</s>}
                  </p>
                </div>
                <a href={similar} className={styles.icon} aria-label={t("saved.findSimilar")} title={t("saved.findSimilar")} onClick={(e) => go(e, similar)}>
                  <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
                </a>
                <button type="button" className={styles.icon} aria-label={fill("saved.removeThis", { name: line.name })} title={t("saved.remove")} onClick={() => removeLines([line.key], { detail: line.name })}>
                  <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
