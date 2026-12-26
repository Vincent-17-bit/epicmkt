import { useEffect, useMemo, useRef, useState } from "react";
import { listedOnly, slugify } from "@epicmkt/shared";
import { actionProps, isPreview } from "../preview.js";
import ItemCard from "../ItemCard.jsx";
import FlowColumns from "../components/FlowColumns.jsx";
import StoreSearch from "./StoreSearch.jsx";
import FeaturedRows from "./FeaturedRows.jsx";
import FilterBar from "./FilterBar.jsx";
import { cardItemOf } from "./cardItem.js";
import ActiveChips from "./ActiveChips.jsx";
import { EMPTY_FILTERS, PAGE_SIZE, applyServiceFilters, buildFacets, countActive, deptKey, effectiveSort, featuredRows, inDepartment, isNew, loadSearchEngine, productsLabel, rankServices, sortOptions, tidyLabel } from "./serviceFilters.js";
import { EMPTY_STORE, activeChips, removeChip } from "./storeParams.js";
import styles from "./Services.module.css";

const DEPT_DEFAULTS = { all: "All", other: "Other", label: "Browse this shop by department" };
const ARRIVAL = "New arrival";

export default function Services({ services: all, count, hitSection, focusSection, focusItem, mode = "live", onOpenItem, labels, departments = [], departmentLabels, renderSave, renderCard, business, Pager, store, onStore }) {
  const listed = useMemo(() => listedOnly(all).filter((svc) => svc && svc.id && String(svc.name ?? "").trim() !== ""), [all]);
  const dept = { ...DEPT_DEFAULTS, ...departmentLabels };
  const preview = isPreview(mode);
  const act = actionProps(preview);
  const [own, setOwn] = useState(EMPTY_STORE);
  const state = store ?? own;
  const latest = useRef(state);
  latest.current = state;
  const commit = (next, options = {}) => (onStore ? onStore(next, options) : setOwn(next));
  const [text, setText] = useState(state.query);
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

  const headRef = useRef(null);
  const seen = useRef(query);
  useEffect(() => {
    if (seen.current === query) return;
    seen.current = query;
    const head = headRef.current;
    if (!head || typeof head.getBoundingClientRect !== "function") return;
    const top = head.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.5) head.scrollIntoView?.({ block: "start" });
  }, [query]);

  const scoped = useMemo(() => inDepartment(listed, filters.dept), [listed, filters.dept]);
  const facets = useMemo(() => buildFacets(scoped, now), [scoped, now]);
  // The ranking engine is fetched once the browser is idle; when it lands, a search in progress is re-ranked.
  const [engineReady, setEngineReady] = useState(false);
  useEffect(() => {
    let live = true;
    const ready = () => loadSearchEngine().then((m) => live && m && setEngineReady(true));
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(ready, { timeout: 4000 });
      return () => { live = false; cancelIdleCallback?.(id); };
    }
    const id = setTimeout(ready, 1500);
    return () => { live = false; clearTimeout(id); };
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ranked = useMemo(() => rankServices(listed, query), [listed, query, engineReady]);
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
  const submit = (word) => commit({ ...state, query: typeof word === "string" ? word : text, page: 1 });
  const clearText = () => {
    setText("");
    commit({ ...state, query: "", page: 1 });
  };

  const suggestions = useMemo(() => (searching ? ranked.slice(0, 5) : []), [searching, ranked]);
  const showBar = canFilter && (chips.length > 0 || facets.sections.length > 1 || facets.price || facets.brands.length > 0 || facets.offers || facets.fresh);
  const card = (svc, extra = {}) => (renderCard ? renderCard(svc, { onSelect: () => onOpenItem?.(svc.id), ...extra }) : <ItemCard item={cardItemOf(svc, business)} onSelect={() => onOpenItem?.(svc.id)} labels={labels} disabled={preview} steady {...extra} />);
  const tryCategories = useMemo(() => (searching && ranked.length === 0 ? buildFacets(listed, now).sections.slice(0, 5) : []), [searching, ranked, listed, now]);
  const anyActive = narrowed || searching;

  return (
    <section className={styles.shop} id="services" aria-labelledby="services-title">
      <FeaturedRows rows={rows} renderCard={card} disabled={preview} arrivalLabel={ARRIVAL} onSeeAll={(id) => change({ ...EMPTY_FILTERS, dept: filters.dept, fresh: id === "new", sort: id === "popular" ? "popular" : "newest" })} />
      <div className={styles.results}>
        <header className={styles.head} ref={headRef}>
          <h2 id="services-title" className={styles.title}>{`All products (${filters.dept ? scoped.length : total})`}</h2>
          {canFilter && (
            <StoreSearch value={text} onChange={setText} onSubmit={submit} onClear={clearText} suggestions={suggestions} total={ranked.length} onPick={onOpenItem} disabled={preview} pending={text.trim() !== query.trim()} storeId={business?.id ?? "store"} />
          )}
        </header>
        {showBar && <FilterBar facets={facets} filters={filters} departments={chips} dept={dept} disabled={preview} onChange={change} />}
        {canFilter && (
          <div className={styles.bar}>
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
        {listed.length === 0 && <p className={styles.empty}>No products listed yet.</p>}
        {listed.length > 0 && filtered.length === 0 && (
          <div className={styles.empty} role="status">
            <p className={styles.emptyTitle}>{searching && ranked.length === 0 ? `No products match “${query.trim()}” in this store.` : "No products match those filters."}</p>
            <p>{searching && ranked.length === 0 ? "Check the spelling or try a more general word." : "Remove a filter to see more."}</p>
            {anyActive && <button type="button" className={styles.reset} onClick={clearAll}>Clear all</button>}
            {tryCategories.length > 0 && (
              <div className={styles.try}>
                <span>Browse instead</span>
                <ul className={styles.tryList}>
                  {tryCategories.map((name) => (
                    <li key={name}>
                      <button type="button" className={styles.reset} onClick={() => { setText(""); commit({ query: "", page: 1, filters: { ...EMPTY_FILTERS, section: name, sort: state.filters.sort } }); }}>{tidyLabel(name)}</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
        {visible.length > 0 && (
          <FlowColumns gridClassName={styles.services} data-preview={preview ? "" : undefined}>
            {visible.map((svc) => {
              const sectionId = firstOfSection.get(svc.id);
              return (
                <li key={svc.id} className={styles.slot} id={sectionId ? `section-${sectionId}` : undefined} data-hit={Boolean(sectionId) && sectionId === hitSection ? "" : undefined}>
                  {card(svc, isNew(svc, now) ? { ribbon: ARRIVAL } : {})}
                </li>
              );
            })}
          </FlowColumns>
        )}
        {Pager && !preview && <Pager pages={pages} page={current} onPage={goToPage} label="Product pages" />}
        {remaining > 0 && (
          <button type="button" className={styles.more} onClick={() => setShown(limit + PAGE_SIZE)}>
            Show more
          </button>
        )}
      </div>
    </section>
  );
}
