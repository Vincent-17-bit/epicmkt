import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronDown, faChevronUp } from "@fortawesome/free-solid-svg-icons";
import { paragraphs } from "../lib/media.js";
import { itemT } from "./labels.js";
import styles from "./ItemDescription.module.css";

// The full description. Paragraph breaks are kept. A long one is clamped (fewer lines on a phone) with a small Read more / Read less
// link under it (the clamp is CSS); the button only appears when the text really overflows.
export default function ItemDescription({ text, t = itemT, dataHl }) {
  const id = useId();
  const bodyRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const parts = paragraphs(text);

  const measure = () => {
    const el = bodyRef.current;
    if (!el || open) return;
    setOverflows(el.scrollHeight > el.clientHeight + 1);
  };
  useLayoutEffect(measure, [text, open]);
  useEffect(() => {
    window.addEventListener("resize", measure);
    const watcher = typeof ResizeObserver === "function" && bodyRef.current ? new ResizeObserver(measure) : null;
    watcher?.observe(bodyRef.current);
    return () => {
      window.removeEventListener("resize", measure);
      watcher?.disconnect();
    };
  }, [text, open]);

  if (!parts.length) return null;
  return (
    <section className={styles.section} aria-labelledby={`${id}-title`} data-description="" data-hl={dataHl}>
      <h3 id={`${id}-title`} className={styles.title}>
        {t("item.description")}
      </h3>
      <div ref={bodyRef} id={`${id}-body`} className={overflows ? `${styles.body} ${styles.faded}` : styles.body} data-open={open ? "true" : "false"}>
        {parts.map((part, index) => (
          <p key={index} className={styles.paragraph}>
            {part}
          </p>
        ))}
      </div>
      {(overflows || open) && (
        <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={`${id}-body`} onClick={() => setOpen((v) => !v)}>
          {open ? t("item.readLess") : t("item.readMore")}
          <FontAwesomeIcon icon={open ? faChevronUp : faChevronDown} aria-hidden="true" />
        </button>
      )}
    </section>
  );
}
