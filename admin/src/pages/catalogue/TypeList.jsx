import { useState } from "react";
import Button from "../../components/Button.jsx";

const SHOW = [
  ["all", "All types", () => true],
  ["drafts", "With a draft", (t) => Boolean(t.draft)],
  ["hidden", "Hidden from sellers", (t) => t.active === false],
  ["used", "In use", (t) => t.items > 0],
  ["unused", "Not used", (t) => !t.items],
];

export function filterTypes(types, { search = "", department = "", show = "all" }) {
  const term = search.trim().toLowerCase();
  const keep = SHOW.find(([id]) => id === show)?.[2] ?? SHOW[0][2];
  return types.filter((t) => (!term || t.name.toLowerCase().includes(term) || t.id.includes(term)) && (!department || t.departmentId === department) && keep(t));
}

const itemCount = (t) => `${t.items} ${t.items === 1 ? "item" : "items"}`;

// Product types pass departments, which adds the two filters. Spec rules only needs the search, and says what each row counts.
export default function TypeList({ types, departments, pickedId, onPick, onNew, describe = itemCount }) {
  const [filters, setFilters] = useState({ search: "", department: "", show: "all" });
  const set = (patch) => setFilters((f) => ({ ...f, ...patch }));
  const shown = filterTypes(types, filters);
  const names = new Map((departments ?? []).map((d) => [d.id, d.name]));

  return (
    <div className="pt-list">
      <label className="field">Find a product type
        <input type="search" value={filters.search} placeholder="Phone, shoes, bread" onChange={(e) => set({ search: e.target.value })} />
      </label>
      {departments && <div className="pt-list__filters">
        <label className="field">Department
          <select value={filters.department} onChange={(e) => set({ department: e.target.value })}>
            <option value="">All</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="field">Show
          <select value={filters.show} onChange={(e) => set({ show: e.target.value })}>
            {SHOW.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
          </select>
        </label>
      </div>}
      <div className="pt-list__head">
        <span className="muted" aria-live="polite">{shown.length} of {types.length}</span>
        {onNew ? <Button size="sm" variant="primary" onClick={onNew}>New type</Button> : null}
      </div>
      {shown.length === 0 ? <p className="muted">No type matches.</p> : (
        <ul className="pt-list__items" aria-label="Product types">
          {shown.map((t) => (
            <li key={t.id}>
              <button type="button" className="pt-item" aria-current={t.id === pickedId ? "true" : undefined} onClick={() => onPick(t.id)}>
                <span className="pt-item__name">{t.name}</span>
                <span className="pt-item__meta">{[names.get(t.departmentId), describe(t)].filter(Boolean).join(" · ")}</span>
                <span className="pt-item__flags">
                  {t.unpublished ? <span className="status-pill status-pill--neutral">New</span> : t.draft ? <span className="status-pill status-pill--degraded">Draft</span> : null}
                  {t.active === false ? <span className="status-pill status-pill--neutral">Hidden</span> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
