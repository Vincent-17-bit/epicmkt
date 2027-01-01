import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faChevronDown, faTableCellsLarge } from "@fortawesome/free-solid-svg-icons";
import { getCategories } from "../../api/index.js";
import { categoryIcon } from "../../lib/categoryIcons.js";
import styles from "./CategoryMenu.module.css";

const CLOSE_DELAY = 160;

export default function CategoryMenu({ value, onChange, sheet = false, className = "" }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const button = useRef(null);
  const timer = useRef(0);
  const byHover = useRef(false);
  const { data } = useQuery({ queryKey: ["categories"], queryFn: getCategories, staleTime: 60_000, enabled: open || Boolean(value) });
  const current = value ? data?.find((c) => c.id === value) : null;
  const label = value ? current?.name ?? "…" : "All";

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) return undefined;
    const away = (event) => {
      if (!wrap.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const enter = (event) => {
    if (event.pointerType !== "mouse") return;
    clearTimeout(timer.current);
    if (!open) byHover.current = true;
    setOpen(true);
  };
  const leave = (event) => {
    if (event.pointerType !== "mouse") return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      byHover.current = false;
      setOpen(false);
    }, CLOSE_DELAY);
  };
  const toggle = () => {
    if (byHover.current) {
      byHover.current = false;
      return;
    }
    setOpen((on) => !on);
  };
  const pick = (id) => {
    setOpen(false);
    byHover.current = false;
    onChange(id);
  };
  const items = () => [...(wrap.current?.querySelectorAll("[role=menuitemradio]") ?? [])];
  const onKeyDown = (event) => {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    if (!open) {
      setOpen(true);
      return;
    }
    const list = items();
    const at = list.indexOf(document.activeElement);
    const next = event.key === "ArrowDown" ? (at + 1) % list.length : (at <= 0 ? list.length : at) - 1;
    list[next]?.focus();
  };

  return (
    <div ref={wrap} className={`${styles.wrap} ${className}`} onPointerEnter={enter} onPointerLeave={leave} onKeyDown={onKeyDown}>
      <button ref={button} type="button" className={styles.button} data-set={value ? "" : undefined} aria-haspopup="menu" aria-expanded={open} aria-label={`Category: ${label}`} onClick={toggle}>
        <span className={styles.label}>{label}</span>
        <FontAwesomeIcon icon={faChevronDown} className={styles.chevron} aria-hidden="true" />
      </button>
      {open && (
        <div className={styles.menu} data-sheet={sheet || undefined} role="menu" aria-label="Search in a category">
          <button type="button" role="menuitemradio" aria-checked={!value} className={styles.item} onClick={() => pick(null)}>
            <span className={styles.icon}>
              <FontAwesomeIcon icon={faTableCellsLarge} />
            </span>
            <span className={styles.name}>All categories</span>
            {!value && <FontAwesomeIcon icon={faCheck} className={styles.check} aria-hidden="true" />}
          </button>
          {(data ?? []).map((c) => (
            <button key={c.id} type="button" role="menuitemradio" aria-checked={value === c.id} className={styles.item} onClick={() => pick(c.id)}>
              <span className={styles.icon}>
                <FontAwesomeIcon icon={categoryIcon(c.icon)} />
              </span>
              <span className={styles.name}>{c.name}</span>
              {value === c.id && <FontAwesomeIcon icon={faCheck} className={styles.check} aria-hidden="true" />}
            </button>
          ))}
          {!data && <span className={styles.loading}>Loading…</span>}
        </div>
      )}
    </div>
  );
}
