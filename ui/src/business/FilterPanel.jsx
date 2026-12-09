import { useEffect, useId, useState } from "react";
import { productsLabel } from "./serviceFilters.js";
import styles from "./FilterPanel.module.css";

function PriceRange({ min, max, bounds, disabled, onCommit, ids }) {
  const [lo, setLo] = useState(min);
  const [hi, setHi] = useState(max);
  useEffect(() => setLo(min), [min]);
  useEffect(() => setHi(max), [max]);
  const commit = () => {
    if (lo !== min || hi !== max) onCommit({ min: lo, max: hi });
  };
  const enter = (e) => {
    if (e.key === "Enter") commit();
  };
  const clean = (v) => v.replace(/\D/g, "").slice(0, 9);
  return (
    <fieldset className={styles.group}>
      <legend className={styles.title}>Price (KSh)</legend>
      <div className={styles.range}>
        <label className={styles.rangeField} htmlFor={ids.min}>
          <span className={styles.rangeLabel}>Min</span>
          <input id={ids.min} className={styles.control} inputMode="numeric" autoComplete="off" placeholder={String(bounds.min)} value={lo} disabled={disabled} onChange={(e) => setLo(clean(e.target.value))} onBlur={commit} onKeyDown={enter} />
        </label>
        <label className={styles.rangeField} htmlFor={ids.max}>
          <span className={styles.rangeLabel}>Max</span>
          <input id={ids.max} className={styles.control} inputMode="numeric" autoComplete="off" placeholder={String(bounds.max)} value={hi} disabled={disabled} onChange={(e) => setHi(clean(e.target.value))} onBlur={commit} onKeyDown={enter} />
        </label>
      </div>
    </fieldset>
  );
}

function Choice({ label, count, pressed, disabled, onClick }) {
  return (
    <li>
      <button type="button" className={styles.choice} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
        <span>{label}</span>
        {count != null && <span className={styles.count}>{count}</span>}
      </button>
    </li>
  );
}

export default function FilterPanel({ facets, filters, departments, dept, total, disabled, onChange, onClear, active, sheet = false, onDone }) {
  const uid = useId();
  const set = (patch) => onChange({ ...filters, ...patch });
  const toggleBrand = (name) => set({ brands: filters.brands.includes(name) ? filters.brands.filter((b) => b !== name) : [...filters.brands, name] });
  const categories = [{ name: "", label: "All", count: null }, ...facets.sections.map((name) => ({ name, label: name, count: facets.sectionCounts[name] }))];
  const deptList = [{ key: "", name: dept.all, count: null }, ...departments.map((d) => ({ key: d.id ?? "other", name: d.id === null ? dept.other : d.name, count: d.count }))];

  return (
    <div className={styles.panel}>
      {departments.length > 0 && (
        <nav className={styles.group} aria-label={dept.label}>
          <h3 className={styles.title}>{dept.title ?? "Department"}</h3>
          <ul className={styles.list}>
            {deptList.map((d) => (
              <Choice key={d.key || "all"} label={d.name} count={d.count} pressed={filters.dept === d.key} disabled={disabled} onClick={() => set({ dept: d.key })} />
            ))}
          </ul>
        </nav>
      )}
      {facets.sections.length > 1 && (
        <nav className={styles.group} aria-label="Category">
          <h3 className={styles.title}>Category</h3>
          <ul className={styles.list}>
            {categories.map((c) => (
              <Choice key={c.name || "all"} label={c.label} count={c.count} pressed={filters.section === c.name} disabled={disabled} onClick={() => set({ section: c.name })} />
            ))}
          </ul>
        </nav>
      )}
      {facets.price && <PriceRange min={filters.min} max={filters.max} bounds={facets.price} disabled={disabled} ids={{ min: `${uid}-min`, max: `${uid}-max` }} onCommit={set} />}
      {facets.brands.length > 0 && (
        <fieldset className={styles.group}>
          <legend className={styles.title}>Brand</legend>
          <ul className={`${styles.list} ${styles.scroll}`}>
            {facets.brands.map((b) => (
              <li key={b.name}>
                <label className={styles.check}>
                  <input type="checkbox" checked={filters.brands.includes(b.name)} disabled={disabled} onChange={() => toggleBrand(b.name)} />
                  <span>{b.name}</span>
                  <span className={styles.count}>{b.count}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      {(facets.offers || facets.fresh) && (
        <fieldset className={styles.group}>
          <legend className={styles.title}>Deals and new</legend>
          <ul className={styles.list}>
            {facets.offers && (
              <li>
                <label className={styles.check}>
                  <input type="checkbox" checked={filters.offer} disabled={disabled} onChange={(e) => set({ offer: e.target.checked })} />
                  <span>On offer</span>
                </label>
              </li>
            )}
            {facets.fresh && (
              <li>
                <label className={styles.check}>
                  <input type="checkbox" checked={filters.fresh} disabled={disabled} onChange={(e) => set({ fresh: e.target.checked })} />
                  <span>New arrivals</span>
                </label>
              </li>
            )}
          </ul>
        </fieldset>
      )}
      {sheet && (
        <div className={styles.footer}>
          <button type="button" className={styles.clear} disabled={disabled || active === 0} onClick={onClear}>Clear all</button>
          <button type="button" className={styles.done} onClick={onDone}>Show {productsLabel(total)}</button>
        </div>
      )}
    </div>
  );
}
