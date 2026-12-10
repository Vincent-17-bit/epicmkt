import { useEffect, useId, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faClockRotateLeft, faMagnifyingGlass, faXmark } from "@fortawesome/free-solid-svg-icons";
import { formatKes } from "@epicmkt/shared";
import { brandsOf, tidyLabel } from "./serviceFilters.js";
import LazyImage from "../components/LazyImage.jsx";
import styles from "./StoreSearch.module.css";

const escape = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function Marked({ text, query }) {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean).map(escape);
  if (!tokens.length) return text;
  return text.split(new RegExp(`(${tokens.join("|")})`, "gi")).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

const RECENT_MAX = 5;
const recentKey = (id) => `epicmkt.recent.${id}`;
const readRecent = (id) => {
  try {
    const list = JSON.parse(window.localStorage.getItem(recentKey(id)) ?? "[]");
    return Array.isArray(list) ? list.filter((v) => typeof v === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
};
const writeRecent = (id, text) => {
  const clean = text.trim();
  if (!clean) return;
  try {
    const next = [clean, ...readRecent(id).filter((v) => v.toLowerCase() !== clean.toLowerCase())].slice(0, RECENT_MAX);
    window.localStorage.setItem(recentKey(id), JSON.stringify(next));
  } catch {
    return;
  }
};

export default function StoreSearch({ value, onChange, onSubmit, onClear, suggestions, total, onPick, disabled, pending = false, placeholder = "Search this store", storeId = "store" }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const wrap = useRef(null);
  const input = useRef(null);
  const uid = useId();
  const list = `${uid}-list`;
  const text = value.trim();
  const rows = suggestions.length;
  const show = open && text.length > 0 && !disabled && !(pending && rows === 0);
  const [recent, setRecent] = useState([]);
  const showRecent = open && text.length === 0 && !disabled && recent.length > 0;

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => {
      if (!wrap.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  useEffect(() => setAt(-1), [value]);

  const submit = (e) => {
    e?.preventDefault();
    setOpen(false);
    input.current?.blur();
    writeRecent(storeId, value);
    onSubmit();
  };

  const pick = (svc) => {
    setOpen(false);
    writeRecent(storeId, value);
    onPick?.(svc.id);
  };

  const again = (word) => {
    setOpen(false);
    input.current?.blur();
    onChange(word);
    writeRecent(storeId, word);
    onSubmit(word);
  };

  const key = (e) => {
    if (e.key === "Escape") {
      if (show) setOpen(false);
      else if (value) onClear();
      return;
    }
    if (!show || !rows) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAt((at + 1) % rows);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAt((at - 1 + rows) % rows);
    } else if (e.key === "Enter" && at >= 0) {
      e.preventDefault();
      pick(suggestions[at]);
    }
  };

  return (
    <div className={styles.wrap} ref={wrap}>
      <form className={styles.box} role="search" onSubmit={submit} data-disabled={disabled ? "" : undefined}>
        <FontAwesomeIcon icon={faMagnifyingGlass} className={styles.glass} aria-hidden="true" />
        <input
          ref={input}
          type="search"
          className={styles.input}
          placeholder={placeholder}
          aria-label={placeholder}
          autoComplete="off"
          enterKeyHint="search"
          role="combobox"
          aria-expanded={show}
          aria-controls={list}
          aria-autocomplete="list"
          aria-activedescendant={at >= 0 ? `${uid}-${at}` : undefined}
          value={value}
          disabled={disabled}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            setRecent(readRecent(storeId));
            setOpen(true);
          }}
          onKeyDown={key}
        />
        {value && !disabled && (
          <button
            type="button"
            className={styles.clear}
            aria-label="Clear search"
            onClick={() => {
              onClear();
              input.current?.focus();
            }}
          >
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
          </button>
        )}
        <button type="submit" className={styles.go} disabled={disabled} aria-label="Search">
          <FontAwesomeIcon icon={faMagnifyingGlass} className={styles.goIcon} aria-hidden="true" />
          <span className={styles.goText}>Search</span>
        </button>
      </form>
      {showRecent && (
        <div className={styles.panel}>
          <p className={styles.heading}>Recent searches</p>
          <ul className={styles.list} aria-label="Recent searches">
            {recent.map((word) => (
              <li key={word}>
                <button type="button" className={styles.pick} onClick={() => again(word)}>
                  <FontAwesomeIcon icon={faClockRotateLeft} className={styles.glass} aria-hidden="true" />
                  <span className={styles.meta}><span className={styles.name}>{word}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {show && (
        <div className={styles.panel}>
          {rows > 0 ? (
            <>
              <ul id={list} className={styles.list} role="listbox" aria-label="Matching products">
                {suggestions.map((svc, i) => (
                  <li key={svc.id} id={`${uid}-${i}`} role="option" aria-selected={at === i} className={styles.option} data-active={at === i ? "" : undefined}>
                    <button type="button" tabIndex={-1} className={styles.pick} onMouseEnter={() => setAt(i)} onClick={() => pick(svc)}>
                      <LazyImage src={svc.imageUrl} ratio="1 / 1" className={styles.thumbImg} frameClassName={styles.thumb} width={96} />
                      <span className={styles.meta}>
                        <span className={styles.name}><Marked text={svc.name} query={text} /></span>
                        {(svc.section || svc.brand) && <span className={styles.sub}>{[svc.section && tidyLabel(svc.section), svc.brand && brandsOf(svc)[0]].filter(Boolean).join(" · ")}</span>}
                      </span>
                      {Number.isFinite(svc.priceKes) && <span className={styles.price}>{formatKes(svc.priceKes)}</span>}
                    </button>
                  </li>
                ))}
              </ul>
              {total > rows && (
                <button type="button" className={styles.all} onClick={submit}>
                  See all {total} results for “{text}”
                </button>
              )}
            </>
          ) : (
            <p id={list} className={styles.none} role="status">No products match “{text}” in this store.</p>
          )}
        </div>
      )}
    </div>
  );
}
