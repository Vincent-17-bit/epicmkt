import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronDown } from "@fortawesome/free-solid-svg-icons";
import styles from "./Dropdown.module.css";

const GAP = 6;
const EDGE = 8;

export default function Dropdown({ label, value = "", count = 0, disabled = false, width = 280, children }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const wrap = useRef(null);
  const button = useRef(null);
  const uid = useId();
  const close = useCallback(() => setOpen(false), []);

  const place = useCallback(() => {
    const el = button.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const room = window.innerWidth - EDGE * 2;
    const w = window.innerWidth < 520 ? room : Math.min(width, room);
    const left = w === room ? EDGE : Math.max(EDGE, Math.min(rect.left, window.innerWidth - w - EDGE));
    setPos({ left, top: rect.bottom + GAP, width: w, maxHeight: Math.max(160, window.innerHeight - rect.bottom - GAP - EDGE) });
  }, [width]);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => {
      if (!wrap.current?.contains(e.target)) close();
    };
    const key = (e) => {
      if (e.key === "Escape") {
        close();
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, close, place]);

  return (
    <div className={styles.wrap} ref={wrap}>
      <button ref={button} type="button" className={styles.button} data-active={count > 0 || value ? "" : undefined} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? uid : undefined} disabled={disabled} onClick={() => setOpen((v) => !v)}>
        <span className={styles.label}>{label}</span>
        {value && <span className={styles.value}>{value}</span>}
        {count > 0 && <span className={styles.count}>{count}</span>}
        <FontAwesomeIcon icon={faChevronDown} className={styles.caret} aria-hidden="true" />
      </button>
      {open && pos && (
        <div id={uid} role="dialog" aria-label={label} className={styles.panel} style={pos}>
          {typeof children === "function" ? children(close) : children}
        </div>
      )}
    </div>
  );
}
