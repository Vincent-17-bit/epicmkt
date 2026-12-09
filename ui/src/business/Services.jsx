import { useEffect, useMemo, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSliders } from "@fortawesome/free-solid-svg-icons";
import { listedOnly, slugify } from "@epicmkt/shared";
import { actionProps, isPreview } from "../preview.js";
import BottomSheet from "../components/BottomSheet.jsx";
import StoreSearch from "./StoreSearch.jsx";
import StoreCard from "./StoreCard.jsx";
import FeaturedRows from "./FeaturedRows.jsx";
import FilterPanel from "./FilterPanel.jsx";
import ActiveChips from "./ActiveChips.jsx";
import { EMPTY_FILTERS, PAGE_SIZE, applyServiceFilters, buildFacets, countActive, deptKey, effectiveSort, featuredRows, inDepartment, isNew, productsLabel, rankServices, sortOptions } from "./serviceFilters.js";
import { EMPTY_STORE, activeChips, removeChip } from "./storeParams.js";
import styles from "./Services.module.css";

const DEPT_DEFAULTS = { all: "All", other: "Other", label: "Browse this shop by department" };
const SHEET_QUERY = "(min-width: 45rem)";

export default function Services({ services: all, count, hitSection, focusSection, focusItem, mode = "live", onOpenItem, labels, departments = [], departmentLabels, renderSave, Pager, store, onStore }) {
  const listed = useMemo(() => listedOnly(all), [all]);
  const dept = { ...DEPT_DEFAULTS, ...departmentLabels };
  const preview = isPreview(mode);
  const act = actionProps(preview);
  const [own, setOwn] = useState(EMPTY_STORE);
  const state = store ?? own;
  const latest = useRef(state);
  latest.current = state;
  const commit = (next, options = {}) => (onStore ? onStore(next, options) : setOwn(next));
  const [text, setText] = useState(state.query);
  const [sheet, setSheet] = useState(false);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [now] = useState(() => Date.now());

  const chips = departments.length > 1 ? departments : [];
  const filters = chips.some((d) => (d.id ?? "other") === state.filters.dept) ? state.filters : { ...state.filters, dept: "" };
  const query = state.query;
  const searching = query.trim() !== "";
  const canFilter = listed.length > 1;
  const total = count ?? listed.length;

  useEffect(() => setText(query), [query]);

  useEffect(() => {
    if (text === latest.current.query) return undefined;
    const id = setTimeout(() => commit({ ...latest.current, query: text, page: 1 }, { replace: true }), 150);
    return () => clearTimeout(id);
  }, [text]);

  useEffect(() => setShown(PAGE_SIZE), [query, state.filters]);

  const scoped = useMemo(() => inDepartment(listed, filters.dept), [listed, filters.dept]);
  const facets = useMemo(() => buildFacets(scoped, now), [scoped, now]);
  const ranked = useMemo(() => rankServices(listed, query), [listed, query]);
  const filtered = useMemo(() => applyServiceFilters(ranked, filters, { now, searching }), [ranked, filters, now, searching]);
  const active = countActive(filters);
  const narrowed = active > 0;
  const sort = effectiveSort(filters.sort, searching);
  const options = sortOptions(searching);
  const appliedChips = useMemo(() => [...(searching ? [{ kind: "query", value: "query", label: `“${query.trim()}”` }] : []), ...activeChips(filters, chips)], [filters, chips, searching, query]);
  const rows = useMemo(() => (searching || narrowed || filters.sort ? [] : featuredRows(scoped, now)), [searching, narrowed, filters.sort, scoped, now]);

  const needed = useMemo(() => {
    if (searching || narrowed) return 0;
    const itemAt = focusItem ? filtered.findIndex((svc) => svc.id === focusItem) : -1;
    const sectionAt = focusSection ? filtered.findIndex((svc) => svc.section && slugify(svc.section) === focusSection) : -1;
    const at = Math.max(itemAt, sectionAt);
    return at < 0 ? 0 : Math.ceil((at + 1) / PAGE_SIZE) * PAGE_SIZE;
  }, [filtered, searching, narrowed, focusItem, focusSection]);
  const limit = Math.max(shown, needed);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const focusPage = needed > 0 ? Math.ceil(needed / PAGE_SIZE) : 1;
  const current = Pager ? Math.min(state.page, pages) : 1;
  const visible = Pager ? filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE) : filtered.slice(0, limit);
  const remaining = Pager ? 0 : filtered.length - visible.length;

  useEffect(() => {
    if (Pager && focusPage > 1 && latest.current.page !== focusPage) commit({ ...latest.current, page: focusPage }, { replace: true });
  }, [focusPage]);

  const firstOfSection = useMemo(() => {
    const seen = new Set();
    const ids = new Map();
    for (const svc of visible) {
      const id = svc.section ? slugify(svc.section) : null;
      if (id && !seen.has(id)) {
        seen.add(id);
        ids.set(svc.id, id);
      }
    }
    return ids;
  }, [visible]);

  const change = (nextFilters) => commit({ ...state, filters: nextFilters, page: 1 });
  const clearAll = () => {
    setText("");
    commit({ query: "", page: 1, filters: { ...EMPTY_FILTERS, sort: state.filters.sort } });
  };
  const goToPage = (n) => {
    commit({ ...state, page: n });
    document.getElementById("services")?.scrollIntoView?.({ block: "start" });
  };
  const submit = () => commit({ ...state, query: text, page: 1 });
  const clearText = () => {
    setText("");
    commit({ ...state, query: "", page: 1 });
  };

  const suggestions = useMemo(() => (searching ? ranked.slice(0, 5) : []), [searching, ranked]);
  const panel = (inSheet) => (
    <FilterPanel facets={facets} filters={filters} departments={chips} dept={dept} total={filtered.length} disabled={preview} onChange={change} onClear={clearAll} active={active + (searching ? 1 : 0)} sheet={inSheet} onDone={() => setSheet(false)} />
  );
  const showRail = canFilter && (chips.length > 0 || facets.sections.length > 1 || facets.price || facets.brands.length > 0 || facets.offers || facets.fresh);
  const anyActive = narrowed || searching;

  return (
    <section className={styles.shop} id="services" aria-labelledby="services-title" data-rail={showRail ? "" : undefined}>
      {showRail && (
        <aside className={styles.rail} aria-label="Filters">
          {panel(false)}
        </aside>
      )}
      <div className={styles.results}>
        <header className={styles.head}>
          <h2 id="services-title" className={styles.title}>{`All products (${filters.dept ? scoped.length : total})`}</h2>
          {canFilter && (
            <StoreSearch value={text} onChange={setText} onSubmit={submit} onClear={clearText} suggestions={suggestions} total={ranked.length} onPick={onOpenItem} disabled={preview} pending={text.trim() !== query.trim()} />
          )}
        </header>
        {canFilter && (
          <div className={styles.bar}>
            {showRail && (
              <button type="button" className={styles.filterBtn} disabled={preview} aria-haspopup="dialog" onClick={() => setSheet(true)}>
                <FontAwesomeIcon icon={faSliders} aria-hidden="true" />
                <span>Filters</span>
                {active > 0 && <span className={styles.badge}>{active}</span>}
              </button>
            )}
            <span className={styles.found} role="status">{productsLabel(filtered.length)}</span>
            <label className={styles.sort}>
              <span>Sort by</span>
              <select value={sort} disabled={preview} onChange={(e) => commit({ ...state, filters: { ...filters, sort: e.target.value }, page: 1 })}>
                {options.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        {canFilter && <ActiveChips chips={appliedChips} disabled={preview} onRemove={(chip) => (chip.kind === "query" ? clearText() : change(removeChip(filters, chip)))} onClearAll={clearAll} />}
        <FeaturedRows rows={rows} isNew={(svc) => isNew(svc, now)} preview={preview} act={act} onOpen={onOpenItem} labels={labels} renderSave={renderSave} />
        {listed.length === 0 && <p className={styles.empty}>No products listed yet.</p>}
        {listed.length > 0 && filtered.length === 0 && (
          <div className={styles.empty} role="status">
            <p className={styles.emptyTitle}>{searching && ranked.length === 0 ? `No products match “${query.trim()}” in this store.` : "No products match those filters."}</p>
            <p>{searching && ranked.length === 0 ? "Check the spelling or try a more general word." : "Remove a filter to see more."}</p>
            {anyActive && <button type="button" className={styles.reset} onClick={clearAll}>Clear all</button>}
          </div>
        )}
        {visible.length > 0 && (
          <ul className={styles.services} data-preview={preview ? "" : undefined}>
            {visible.map((svc) => {
              const sectionId = firstOfSection.get(svc.id);
              return (
                <li key={svc.id} className={styles.slot}>
                  <StoreCard svc={svc} fresh={isNew(svc, now)} preview={preview} act={act} onOpen={onOpenItem} labels={labels} save={renderSave && !preview ? renderSave(svc) : null} anchor={sectionId ? `section-${sectionId}` : undefined} hit={Boolean(sectionId) && sectionId === hitSection} />
                </li>
              );
            })}
          </ul>
        )}
        {Pager && !preview && <Pager pages={pages} page={current} onPage={goToPage} label="Product pages" />}
        {remaining > 0 && (
          <button type="button" className={styles.more} onClick={() => setShown(limit + PAGE_SIZE)}>
            Show more
          </button>
        )}
      </div>
      {showRail && (
        <BottomSheet open={sheet} onClose={() => setSheet(false)} labelledBy="filters-title" closeAbove={SHEET_QUERY} className={styles.still}>
          {sheet && (
            <div className={styles.sheet}>
              <h2 id="filters-title" className={styles.sheetTitle}>Filters</h2>
              {panel(true)}
            </div>
          )}
        </BottomSheet>
      )}
    </section>
  );
}
