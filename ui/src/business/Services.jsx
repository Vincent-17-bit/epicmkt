import { useEffect, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronRight, faMagnifyingGlass } from "@fortawesome/free-solid-svg-icons";
import { formatKes, listedOnly, slugify } from "@epicmkt/shared";
import { actionProps, isPreview } from "../preview.js";
import LazyImage from "../components/LazyImage.jsx";
import OfferChip from "../components/OfferChip.jsx";
import StockTag from "../components/StockTag.jsx";
import { groupServices } from "./groupServices.js";
import ServiceFilter from "./ServiceFilter.jsx";
import { EMPTY_FILTERS, PAGE_SIZE, SORTS, applyServiceFilters, buildFacets, countActive, searchServices } from "./serviceFilters.js";
import styles from "./Services.module.css";

const DEPT_DEFAULTS = { all: "All", other: "Other", label: "Browse this shop by department" };

export default function Services({ services: all, count, hitSection, focusSection, focusItem, mode = "live", onOpenItem, labels, departments = [], departmentLabels, renderSave, Pager }) {
  // Out of stock items are not listed to customers. The database already leaves them out; this keeps one from showing.
  const listed = useMemo(() => listedOnly(all), [all]);
  // A shop that sells in more than one department gets a row of chips; "other" is the items with no type (id null).
  const dept = { ...DEPT_DEFAULTS, ...departmentLabels };
  const [deptId, setDeptId] = useState(null);
  const chips = departments.length > 1 ? departments : [];
  const picked = chips.some((d) => (d.id ?? "other") === deptId) ? deptId : null;
  const services = useMemo(() => (picked === null ? listed : listed.filter((s) => (s.departmentId ?? "other") === picked)), [listed, picked]);
  const preview = isPreview(mode);
  const act = actionProps(preview);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [ownText, setText] = useState("");
  const text = ownText;
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE_SIZE);
  const [page, setPage] = useState(1);
  const facets = useMemo(() => buildFacets(services), [services]);
  const filtered = useMemo(() => applyServiceFilters(searchServices(services, query), filters), [services, query, filters]);
  const active = countActive(filters);
  const narrowed = active > 0 || filters.section !== "";
  const searching = query.trim() !== "";
  const sorted = filters.sort !== "default";
  const canFilter = services.length > 1;
  const total = count ?? services.length;

  useEffect(() => {
    const id = setTimeout(() => setQuery(text), 150);
    return () => clearTimeout(id);
  }, [text]);

  useEffect(() => {
    setShown(PAGE_SIZE);
    setPage(1);
  }, [query, filters, picked]);

  const ordered = useMemo(() => (sorted ? filtered : groupServices(filtered).flatMap((g) => g.items)), [filtered, sorted]);
  const needed = useMemo(() => {
    if (searching || narrowed) return 0;
    const itemAt = focusItem ? ordered.findIndex((svc) => svc.id === focusItem) : -1;
    const sectionAt = focusSection ? ordered.findIndex((svc) => svc.section && slugify(svc.section) === focusSection) : -1;
    const at = Math.max(itemAt, sectionAt);
    return at < 0 ? 0 : Math.ceil((at + 1) / PAGE_SIZE) * PAGE_SIZE;
  }, [ordered, searching, narrowed, focusItem, focusSection]);
  const limit = Math.max(shown, needed);
  const pages = Math.max(1, Math.ceil(ordered.length / PAGE_SIZE));
  const focusPage = needed > 0 ? Math.ceil(needed / PAGE_SIZE) : 1;
  const current = Pager ? Math.min(page, pages) : 1;
  const visible = Pager ? ordered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE) : ordered.slice(0, limit);
  const groups = sorted ? [{ id: null, name: null, items: visible }] : groupServices(visible);
  useEffect(() => {
    if (focusPage > 1) setPage(focusPage);
  }, [focusPage]);

  const remaining = Pager ? 0 : ordered.length - visible.length;
  const goToPage = (n) => {
    setPage(n);
    document.getElementById("services")?.scrollIntoView?.({ block: "start" });
  };

  const clearAll = () => {
    setFilters({ ...EMPTY_FILTERS, sort: filters.sort });
    setText("");
    setQuery("");
  };

  const categories = [{ name: null, label: "All", count: services.length }, ...facets.sections.map((name) => ({ name, label: name, count: facets.sectionCounts[name] }))];
  const pickSection = (name) => setFilters({ ...filters, section: name ?? "" });
  const deptList = [{ id: null, key: null, name: dept.all, count: total }, ...chips.map((d) => ({ ...d, key: d.id ?? "other", name: d.id === null ? dept.other : d.name }))];
  const showRail = chips.length > 0 || facets.sections.length > 1 || canFilter;

  return (
    <section className={styles.shop} id="services" aria-labelledby="services-title">
      {showRail && (
        <aside className={styles.rail} aria-label="Browse and filter">
          {chips.length > 0 && (
            <nav className={styles.railBlock} aria-label={dept.label}>
              <h3 className={styles.railTitle}>{dept.title ?? "Departments"}</h3>
              <ul className={styles.railList}>
                {deptList.map((d) => (
                  <li key={d.key ?? "all"}>
                    <button type="button" className={styles.railItem} aria-pressed={picked === d.key} disabled={preview} onClick={() => setDeptId(d.key)}>
                      <span>{d.name}</span>
                      <span className={styles.railEnd}><span className={styles.deptCount}>{d.count}</span><FontAwesomeIcon icon={faChevronRight} aria-hidden="true" /></span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          {facets.sections.length > 1 && (
            <nav className={styles.railBlock} aria-label="Store category">
              <h3 className={styles.railTitle}>Store Category</h3>
              <ul className={styles.railList}>
                {categories.map((c) => (
                  <li key={c.name ?? "all"}>
                    <button type="button" className={styles.railItem} aria-pressed={filters.section === (c.name ?? "")} disabled={preview} onClick={() => pickSection(c.name)}>
                      <span>{c.label}</span>
                      <span className={styles.railEnd}><span className={styles.deptCount}>{c.count}</span><FontAwesomeIcon icon={faChevronRight} aria-hidden="true" /></span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          {canFilter && (
            <div className={styles.railBlock}>
              <h3 className={styles.railTitle}>Filter</h3>
              <ServiceFilter facets={facets} filters={filters} onChange={setFilters} disabled={preview} inline />
            </div>
          )}
        </aside>
      )}
      <div className={styles.results}>
        <header className={styles.head}>
          <h2 id="services-title" className={styles.title}>{`All products (${picked === null ? total : services.length})`}</h2>
          {canFilter && (
            <form
              className={styles.find}
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                setQuery(text);
              }}
            >
              <input
                type="search"
                className={styles.search}
                placeholder="Search this store"
                aria-label="Search this store"
                autoComplete="off"
                value={text}
                disabled={preview}
                onChange={(e) => setText(e.target.value)}
              />
              <button type="submit" className={styles.go} disabled={preview} aria-label="Search">
                <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" />
              </button>
            </form>
          )}
        </header>
        {canFilter && (
          <div className={styles.bar}>
            <span className={styles.found} role="status">
              {narrowed || searching ? `Showing ${filtered.length} of ${services.length}` : `${services.length} ${services.length === 1 ? "product" : "products"}`}
              {(narrowed || searching) && (
                <button type="button" className={styles.reset} onClick={clearAll}>
                  Clear
                </button>
              )}
            </span>
            <label className={styles.sort}>
              <span>Sort by</span>
              <select value={filters.sort} disabled={preview} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
                {SORTS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
            <span className={styles.filterTop}><ServiceFilter facets={facets} filters={filters} onChange={setFilters} disabled={preview} /></span>
          </div>
        )}
        {facets.sections.length > 1 && (
          <div className={`${styles.depts} ${styles.deptsTop}`} role="group" aria-label="Browse by category">
            {categories.map((c) => (
              <button key={c.name ?? "all"} type="button" className={styles.dept} aria-pressed={filters.section === (c.name ?? "")} disabled={preview} onClick={() => pickSection(c.name)}>
                {c.label} <span className={styles.deptCount}>{c.count}</span>
              </button>
            ))}
          </div>
        )}
        {chips.length > 0 && (
          <div className={`${styles.depts} ${styles.deptsTop}`} role="group" aria-label={dept.label}>
            <button type="button" className={styles.dept} aria-pressed={picked === null} disabled={preview} onClick={() => setDeptId(null)}>
              {dept.all}
            </button>
            {chips.map((d) => {
              const id = d.id ?? "other";
              return (
                <button key={id} type="button" className={styles.dept} aria-pressed={picked === id} disabled={preview} onClick={() => setDeptId(id)}>
                  {d.id === null ? dept.other : d.name} <span className={styles.deptCount}>{d.count}</span>
                </button>
              );
            })}
          </div>
        )}
      {services.length === 0 && <p className={styles.empty}>No products listed yet.</p>}
      {services.length > 0 && filtered.length === 0 && (
        <p className={styles.empty}>{searching ? "Nothing matches your search." : "Nothing matches those filters."}</p>
      )}
      {groups.map((group) => (
        <div
          key={group.id ?? "all"}
          id={group.id ? `section-${group.id}` : undefined}
          className={[styles.group, group.id && group.id === hitSection && styles.sectionHit].filter(Boolean).join(" ")}
          data-preview={preview ? "" : undefined}
        >
          {group.name && <h3 className={styles.h3}>{group.name}</h3>}
          <ul className={styles.services} data-preview={preview ? "" : undefined}>
            {group.items.map((svc) => (
              <li key={svc.id} className={styles.service} data-save={renderSave && !preview ? "" : undefined}>
                <button type="button" className={styles.serviceBtn} {...act.button(() => onOpenItem?.(svc.id))} aria-haspopup="dialog">
                  <span className={styles.serviceMedia}>
                    <LazyImage src={svc.imageUrl} ratio="1 / 1" className={styles.serviceImg} frameClassName={styles.serviceFrame} width={480} />
                    <OfferChip offer={svc.offer} className={styles.serviceOffer} />
                    <StockTag item={svc} labels={labels} className={styles.stockTag} onPicture />
                  </span>
                  <span className={styles.serviceText}>
                    <span className={`${styles.h3} ${styles.serviceName}`}>{svc.name}</span>
                    {Number.isFinite(svc.priceKes) && <span className={styles.price}>{formatKes(svc.priceKes)}</span>}
                  </span>
                </button>
                {/* The Save heart is the item button's sibling, never inside it, and never shown in the seller's preview. */}
                {renderSave && !preview && <span className={styles.save}>{renderSave(svc)}</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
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
