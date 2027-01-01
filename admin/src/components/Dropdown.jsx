import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faChevronDown } from "@fortawesome/free-solid-svg-icons";
import { useDismiss } from "../hooks/useDismiss.js";
import "../styles/components/dropdown.css";

const EDGE = 8; // space kept between the menu and the screen edge
const BOTTOM_BAR = 80; // the phone tab bar covers the bottom of the screen

/**
 * A button that opens our own list of choices, looking the same on every device (a native list cannot be styled on phones).
 * The list opens under the button, is nudged sideways to stay on screen, and scrolls when it is taller than the room left.
 * `groups` is [{ label?, options: [{ value, label, hint?, count? }] }]. `children` is what the button shows.
 */
export default function Dropdown({ label, groups, value, onChange, children, footer, className = "", buttonProps }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(boxRef, open, close, buttonRef);
  const items = () => [...menuRef.current.querySelectorAll('[role="menuitemradio"]')];

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!open || !menu) return;
    const box = menu.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const shift = box.left < EDGE ? EDGE - box.left : Math.min(0, width - EDGE - box.right);
    menu.style.setProperty("--dropdown-shift", `${shift}px`);
    menu.style.setProperty("--dropdown-room", `${Math.max(192, window.innerHeight - box.top - BOTTOM_BAR)}px`);
  }, [open]);

  // Focus starts on the current choice.
  useEffect(() => {
    if (!open) return;
    (menuRef.current.querySelector('[aria-checked="true"]') ?? items()[0])?.focus();
  }, [open]);

  const choose = (next) => {
    close();
    buttonRef.current?.focus({ preventScroll: true });
    if (next !== value) onChange(next);
  };
  const onKeyDown = (event) => {
    if (event.key === "Tab") return close();
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const list = items();
    const at = list.indexOf(document.activeElement);
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: list.length - 1 }[event.key];
    list[(next + list.length) % list.length].focus();
  };

  return (
    <div className={`dropdown ${className}`} ref={boxRef}>
      <button ref={buttonRef} type="button" className="dropdown__button" aria-haspopup="menu" aria-expanded={open} aria-label={label} {...buttonProps} onClick={() => setOpen((was) => !was)}>
        {children}
        <FontAwesomeIcon icon={faChevronDown} className="dropdown__caret" aria-hidden="true" />
      </button>
      {open ? (
        <div className="dropdown__menu" ref={menuRef} onKeyDown={onKeyDown}>
          <div className="dropdown__list" role="menu" aria-label={label}>
            {groups.map((group, index) => (
              <div key={group.label ?? index} className="dropdown__group" role="group" aria-label={group.label}>
                {group.label ? <div className="dropdown__heading" aria-hidden="true">{group.label}</div> : null}
                {group.options.map((option) => (
                  <button key={option.value} type="button" className="dropdown__item" role="menuitemradio" aria-checked={value === option.value} tabIndex={-1} onClick={() => choose(option.value)}>
                    {option.hint ? <span className="dropdown__hint" aria-hidden="true">{option.hint}</span> : null}
                    <span className="dropdown__text">{option.label}</span>
                    {option.count !== undefined ? <span className="dropdown__count">{option.count}</span> : null}
                    <FontAwesomeIcon icon={faCheck} className="dropdown__check" aria-hidden="true" />
                  </button>
                ))}
              </div>
            ))}
          </div>
          {footer}
        </div>
      ) : null}
    </div>
  );
}
