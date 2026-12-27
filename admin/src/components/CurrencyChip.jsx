import { useCallback, useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faChevronDown, faCoins } from "@fortawesome/free-solid-svg-icons";
import { moneyIn } from "@epicmkt/shared";
import { useDismiss } from "../hooks/useDismiss.js";
import { setAdminView, useAdminView, useKesPerUsd, useRateIsLive } from "../lib/displayCurrency.js";

const CHOICES = [
  { id: "own", label: "As each shop saved it" },
  { id: "KES", label: "Kenya shillings (KES)" },
  { id: "USD", label: "US dollars (USD)" }
];

const rateText = (rate) => moneyIn(rate, "KES").replace("KES ", "1 USD = KES ");

/**
 * Header menu for how the admin reads money: each shop's own currency as saved, all in KES, or all in USD. Display only.
 * Our own menu rather than a <select>, so it always opens right under the button (a native list opens wherever the device likes).
 * `confirmLeave` is asked before a switch, because a switch redraws the page and clears anything typed and not yet saved.
 */
export default function CurrencyChip({ confirmLeave = () => true }) {
  const view = useAdminView();
  const rate = useKesPerUsd();
  const live = useRateIsLive();
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const buttonRef = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(boxRef, open, close, buttonRef);
  const items = () => [...boxRef.current.querySelectorAll('[role="menuitemradio"]')];

  // Focus starts on the current choice.
  useEffect(() => {
    if (open) boxRef.current.querySelector('[aria-checked="true"]')?.focus();
  }, [open]);

  const choose = (id) => {
    close();
    buttonRef.current?.focus({ preventScroll: true });
    if (id !== view && confirmLeave()) setAdminView(id);
  };
  const onKey = (event) => {
    if (event.key === "Tab") return close();
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const list = items();
    list[(list.indexOf(document.activeElement) + step + list.length) % list.length].focus();
  };

  return (
    <div className="admin-currency" ref={boxRef} data-testid="currency-chip">
      <button ref={buttonRef} type="button" className="admin-currency__button" aria-haspopup="menu" aria-expanded={open} aria-label={view === "own" ? "Show amounts in" : `Show amounts in: ${view}`} title="Show amounts in" onClick={() => setOpen((value) => !value)}>
        <FontAwesomeIcon icon={faCoins} aria-hidden="true" />
        {view === "own" ? null : <span className="admin-currency__code">{view}</span>}
        <FontAwesomeIcon icon={faChevronDown} className="admin-currency__caret" aria-hidden="true" />
      </button>
      {open ? (
        <div className="admin-currency__menu" onKeyDown={onKey}>
          <ul role="menu" aria-label="Show amounts in">
            {CHOICES.map((c) => (
              <li key={c.id} role="none">
                <button type="button" role="menuitemradio" aria-checked={view === c.id} tabIndex={-1} onClick={() => choose(c.id)}>
                  <span>{c.label}</span>
                  {view === c.id ? <FontAwesomeIcon icon={faCheck} aria-hidden="true" /> : null}
                </button>
              </li>
            ))}
          </ul>
          <p className="admin-currency__rate">{rateText(rate)}{live ? "" : " (estimate: today's rate could not be read)"}. Only changes how amounts are shown.</p>
        </div>
      ) : null}
    </div>
  );
}

/** Shown only while amounts are converted: says so, at what rate, and how to go back. */
export function ConvertedNote() {
  const view = useAdminView();
  const rate = useKesPerUsd();
  const live = useRateIsLive();
  if (view === "own") return null;
  return (
    <p className="admin-currency-note" role="status" data-testid="converted-note">
      Showing {view} at {rateText(rate)}{live ? "" : " (estimate)"}. Display only; payments are made in KES.{" "}
      <button type="button" onClick={() => setAdminView("own")}>Show each shop as saved</button>
    </p>
  );
}
