import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronDown } from "@fortawesome/free-solid-svg-icons";
import styles from "./ExpandButton.module.css";

function backToTop(anchor) {
  const el = anchor?.current;
  if (!el) return;
  requestAnimationFrame(() => {
    const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 64;
    if (el.getBoundingClientRect().top >= header) return;
    el.style.scrollMarginTop = `${header + 56}px`;
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView?.({ block: "start", behavior: calm ? "auto" : "smooth" });
  });
}

// The one "show more / show fewer" control of the item page. `anchor` is the block that grows: when it is folded again and its top has
// scrolled out of view, the page returns to its top so the buyer is not left in the middle of what follows.
export default function ExpandButton({ expanded, onToggle, controls, anchor, variant = "chip", icon = true, className = "", children }) {
  const click = () => {
    onToggle(!expanded);
    if (expanded) backToTop(anchor);
  };
  return (
    <button type="button" className={`${styles.button} ${variant === "link" ? styles.link : styles.chip} ${className}`} aria-expanded={expanded} aria-controls={controls} onClick={click}>
      <span>{children}</span>
      {icon && <FontAwesomeIcon icon={faChevronDown} className={styles.icon} aria-hidden="true" />}
    </button>
  );
}
