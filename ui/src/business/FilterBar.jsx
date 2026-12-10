import { useEffect, useId, useMemo, useState } from "react";
import { tidyLabel } from "./serviceFilters.js";
import Dropdown from "./Dropdown.jsx";
import styles from "./FilterBar.module.css";

const FIND_AT = 8;

function Options({ options, selected, multi, onPick, find, label, onDone }) {
  const [text, setText] = useState("");
  const uid = useId();
  const shown = useMemo(() => {
    const q = text.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, text]);
  return (
    <div className={styles.options}>
      {find && (
        <input type="search" className={styles.find} placeholder={`Find ${label.toLowerCase()}`} aria-label={`Find ${label.toLowerCase()}`} value={text} onChange={(e) => setText(e.target.value)} />
      )}
      <ul className={styles.list} role={multi ? "group" : "listbox"} aria-label={label} id={uid}>
        {shown.map((o) => {
          const on = selected.includes(o.value);
          return (
            <li key={o.value || "all"} role={multi ? undefined : "option"} aria-selected={multi ? undefined : on}>
              <button type="button" className={styles.option} aria-pressed={multi ? on : undefined} data-on={on ? "" : undefined} onClick={() => onPick(o.value)}>
                <span className={styles.mark} data-box={multi ? "" : undefined} aria-hidden="true" />
                <span className={styles.text}>{o.label}</span>
                {o.count != null && <span className={styles.num}>{o.count}</span>}
              </button>
            </li>
          );
        })}
        {shown.length === 0 && <li className={styles.none}>Nothing found</li>}
      </ul>
      {multi && (
        <div className={styles.actions}>
          <button type="button" className={styles.apply} onClick={onDone}>Done</button>
        </div>
      )}
    </div>
  );
}

function Price({ min, max, bounds, onApply, close }) {
  const [lo, setLo] = useState(min);
  const [hi, setHi] = useState(max);
  useEffect(() => setLo(min), [min]);
  useEffect(() => setHi(max), [max]);
  const clean = (v) => v.replace(/\D/g, "").slice(0, 9);
  const apply = () => {
    onApply({ min: lo, max: hi });
    close();
  };
  return (
    <form className={styles.price} onSubmit={(e) => { e.preventDefault(); apply(); }}>
      <div className={styles.range}>
        <label className={styles.field}>
          <span>Min (KSh)</span>
          <input className={styles.input} inputMode="numeric" autoComplete="off" placeholder={String(bounds.min)} value={lo} onChange={(e) => setLo(clean(e.target.value))} />
        </label>
        <label className={styles.field}>
          <span>Max (KSh)</span>
          <input className={styles.input} inputMode="numeric" autoComplete="off" placeholder={String(bounds.max)} value={hi} onChange={(e) => setHi(clean(e.target.value))} />
        </label>
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.ghost} disabled={lo === "" && hi === "" && min === "" && max === ""} onClick={() => { setLo(""); setHi(""); onApply({ min: "", max: "" }); close(); }}>Clear</button>
        <button type="submit" className={styles.apply}>Apply</button>
      </div>
    </form>
  );
}

const priceValue = (min, max) => (min !== "" && max !== "" ? `${min}–${max}` : min !== "" ? `${min}+` : max !== "" ? `≤ ${max}` : "");

export default function FilterBar({ facets, filters, departments, dept, disabled, onChange }) {
  const set = (patch) => onChange({ ...filters, ...patch });
  const deptOptions = [{ value: "", label: dept.all, count: null }, ...departments.map((d) => ({ value: d.id ?? "other", label: d.id === null ? dept.other : tidyLabel(d.name), count: d.count }))];
  const sectionOptions = [{ value: "", label: "All", count: null }, ...facets.sections.map((name) => ({ value: name, label: tidyLabel(name), count: facets.sectionCounts[name] }))];
  const brandOptions = facets.brands.map((b) => ({ value: b.name, label: b.name, count: b.count }));
  const deptName = deptOptions.find((o) => o.value === filters.dept)?.label ?? "";
  const sectionName = filters.section ? tidyLabel(filters.section) : "";

  const entries = [
    departments.length > 0 && (
      <Dropdown key="dept" label={dept.title ?? "Department"} value={filters.dept ? deptName : ""} disabled={disabled}>
        {(close) => <Options options={deptOptions} selected={[filters.dept]} label={dept.title ?? "Department"} find={deptOptions.length > FIND_AT} onPick={(v) => { set({ dept: v, section: "" }); close(); }} />}
      </Dropdown>
    ),
    facets.sections.length > 1 && (
      <Dropdown key="section" label="Category" value={sectionName} disabled={disabled}>
        {(close) => <Options options={sectionOptions} selected={[filters.section]} label="Category" find={sectionOptions.length > FIND_AT} onPick={(v) => { set({ section: v }); close(); }} />}
      </Dropdown>
    ),
    facets.price && (
      <Dropdown key="price" label="Price" value={priceValue(filters.min, filters.max)} disabled={disabled} width={300}>
        {(close) => <Price min={filters.min} max={filters.max} bounds={facets.price} onApply={set} close={close} />}
      </Dropdown>
    ),
    brandOptions.length > 0 && (
      <Dropdown key="brand" label="Brand" count={filters.brands.length} disabled={disabled}>
        {(close) => <Options options={brandOptions} selected={filters.brands} multi label="Brand" find={brandOptions.length > FIND_AT} onDone={close} onPick={(v) => set({ brands: filters.brands.includes(v) ? filters.brands.filter((b) => b !== v) : [...filters.brands, v] })} />}
      </Dropdown>
    ),
    facets.offers && (
      <button key="offer" type="button" className={styles.toggle} aria-pressed={filters.offer} disabled={disabled} onClick={() => set({ offer: !filters.offer })}>On offer</button>
    ),
    facets.fresh && (
      <button key="fresh" type="button" className={styles.toggle} aria-pressed={filters.fresh} disabled={disabled} onClick={() => set({ fresh: !filters.fresh })}>New arrivals</button>
    )
  ].filter(Boolean);

  if (!entries.length) return null;
  return <div className={styles.bar} role="group" aria-label="Filters">{entries}</div>;
}
