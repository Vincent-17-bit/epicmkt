import { Children, useCallback, useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronLeft, faChevronRight } from "@fortawesome/free-solid-svg-icons";
import styles from "./Scroller.module.css";

export default function Scroller({ children, label, className = "" }) {
  const row = useRef(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  const items = Children.toArray(children);
  const count = items.length;

  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft < max - 4 });
  }, []);

  useEffect(() => {
    measure();
    const el = row.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [measure, count]);

  const page = (dir) => () => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.85, behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

  const keys = (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const all = [...row.current.querySelectorAll("button, a")];
    const at = all.indexOf(document.activeElement);
    if (at < 0) return;
    e.preventDefault();
    const next = all[Math.min(all.length - 1, Math.max(0, at + (e.key === "ArrowRight" ? 1 : -1)))];
    next.focus();
  };

  return (
    <div className={`${styles.frame} ${className}`}>
      <ul ref={row} className={styles.row} aria-label={label} onScroll={measure} onKeyDown={keys}>
        {items.map((child, i) => (
          <li key={child.key ?? i} className={styles.cell}>{child}</li>
        ))}
      </ul>
      <button type="button" className={`${styles.nav} ${styles.prev}`} aria-label={`Scroll ${label} back`} disabled={!edge.left} tabIndex={-1} onClick={page(-1)}>
        <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
      </button>
      <button type="button" className={`${styles.nav} ${styles.next}`} aria-label={`Scroll ${label} forward`} disabled={!edge.right} tabIndex={-1} onClick={page(1)}>
        <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
      </button>
    </div>
  );
}
