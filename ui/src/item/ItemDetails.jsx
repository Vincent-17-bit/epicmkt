import { useRef, useState } from "react";
import { dedupeDescription } from "../lib/media.js";
import ItemDescription from "./ItemDescription.jsx";
import ItemNotices from "./ItemNotices.jsx";
import ItemWorksWith from "./ItemWorksWith.jsx";
import { cleanNotices, cleanWorksWith } from "@epicmkt/shared";
import { HIGHLIGHT_LIMIT, normalizeHighlights } from "./itemView.js";
import ExpandButton from "./ExpandButton.jsx";
import { itemT } from "./labels.js";
import styles from "./ItemView.module.css";

function Highlights({ items, t, dataHl }) {
  const [all, setAll] = useState(false);
  const box = useRef(null);
  const shown = all ? items : items.slice(0, HIGHLIGHT_LIMIT);
  return (
    <section ref={box} className={styles.about} aria-labelledby="item-about" data-hl={dataHl}>
      <h3 id="item-about" className={styles.aboutTitle}>
        {t("item.highlights")}
      </h3>
      <ul className={styles.bullets}>
        {shown.map((entry, index) => (
          <li key={index} className={styles.bullet}>
            {entry.title && <strong className={styles.lead}>【{entry.title}】</strong>}
            {entry.title ? <span className={styles.leadSep}>: </span> : null}
            {entry.text}
          </li>
        ))}
      </ul>
      {items.length > HIGHLIGHT_LIMIT && (
        <div className={styles.aboutActions}>
          <ExpandButton variant="link" className={styles.aboutMore} expanded={all} onToggle={setAll} anchor={box}>
            {all ? t("item.readLess") : t("item.readMore")}
          </ExpandButton>
        </div>
      )}
    </section>
  );
}

// The Details slot: the first highlight with Read more for the rest, and the description. The specs table is the separate specs slot.
// Renders nothing when there is nothing to show.
export default function ItemDetails({ item, t = itemT, marks }) {
  const mark = (part) => marks?.(part);
  const highlights = normalizeHighlights(item.highlights);
  const fullDescription = dedupeDescription(item.shortDescription, item.description);
  // Notes buyers must see (migration 0138) sit right under "About this item", before the description.
  const notices = cleanNotices(item.notices);
  const works = cleanWorksWith(item.worksWith);
  if (highlights.length === 0 && !fullDescription && notices.length === 0 && !works) return null;
  return (
    <>
      {highlights.length > 0 && <Highlights key={`highlights-${item.id}`} dataHl={mark("highlights")} items={highlights} t={t} />}
      {notices.length > 0 && <ItemNotices notices={notices} />}
      {works && <ItemWorksWith worksWith={works} picture={item.imageUrl} />}
      {fullDescription && <ItemDescription key={`description-${item.id}`} text={fullDescription} t={t} dataHl={mark("description")} />}
    </>
  );
}
