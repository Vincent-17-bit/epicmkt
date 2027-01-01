import { useRef } from "react";
import Dropdown from "./Dropdown.jsx";
import { useMediaQuery } from "../lib/useMediaQuery.js";

export default function Tabs({ tabs, value, onChange, counts, label, idPrefix }) {
  const refs = useRef({});
  // On a phone a long row of tabs runs off the screen, so it becomes one dropdown that lists them all.
  const compact = useMediaQuery("(max-width: 47.99rem)") && tabs.length > 3;

  const onKeyDown = (event, index) => {
    const moves = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
    if (!(event.key in moves)) return;
    const next = tabs[(moves[event.key] + tabs.length) % tabs.length];
    event.preventDefault();
    onChange(next.id);
    refs.current[next.id]?.focus();
  };

  if (compact) {
    const countOf = (id) => (counts && counts[id] !== "" ? counts[id] ?? "–" : undefined);
    const selected = tabs.find((tab) => tab.id === value) ?? tabs[0];
    return (
      <Dropdown
        className="tabs-select"
        label={`${label}: ${selected.label}${countOf(selected.id) === undefined ? "" : ` (${countOf(selected.id)})`}`}
        buttonProps={{ id: `${idPrefix}-tab-${value}` }}
        groups={[{ options: tabs.map((tab) => ({ value: tab.id, label: tab.label, count: countOf(tab.id) })) }]}
        value={value}
        onChange={onChange}
      >
        <span className="dropdown__value">
          <span>{selected.label}</span>
          {countOf(selected.id) === undefined ? null : <span className="dropdown__count">{countOf(selected.id)}</span>}
        </span>
      </Dropdown>
    );
  }

  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((tab, index) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            ref={(node) => {
              refs.current[tab.id] = node;
            }}
            id={`${idPrefix}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={selected ? 0 : -1}
            className="tabs__tab"
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {tab.label}
            {counts && counts[tab.id] !== "" ? <span className="tabs__count">{counts[tab.id] ?? "–"}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
