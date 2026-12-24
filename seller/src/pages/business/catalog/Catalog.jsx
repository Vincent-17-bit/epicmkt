import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  SORT_OPTIONS, TRACKER, activeChips, buildCatalogQuery, clearFilters, computeStats, enrichItems, filterCount, hasActiveFilters, parseCatalogQuery,
  priceBounds, reorderIds, runCatalogQuery, sectionsOf, showingSummary, statsFromRpc, trackerFilter,
} from "@epicmkt/shared";
import * as api from "../../../api/index.js";
import { errorText } from "../../../lib/errors.js";
import { useMedia } from "../../../lib/useMedia.js";
import { useSettings } from "../../../state/settings.js";
import { useRenewNotice } from "../../../lib/useRenewNotice.js";
import ui from "../../../styles/ui.module.css";
import BulkBar, { AvailabilityDialog, PriceDialog, SectionDialog, TypeDialog } from "./BulkBar.jsx";
import FilterPanel from "./FilterPanel.jsx";
import ImportDialog from "./ImportDialog.jsx";
import ShareDialog from "./ShareDialog.jsx";
import { setTypeReport } from "@epicmkt/shared";
import ItemInsights from "./ItemInsights.jsx";
import PerformancePanel from "../PerformancePanel.jsx";
import ListRow from "./ListRow.jsx";
import PriceTable from "./PriceTable.jsx";
import ListingCard from "./ListingCard.jsx";
import Modal from "./Modal.jsx";
import RestockDialog from "./RestockDialog.jsx";
import SavedViews from "./SavedViews.jsx";
import Tracker from "./Tracker.jsx";
import { readDevicePref, storeDevicePref } from "./cardItem.js";
import { productTypesReady } from "./AddItem.data.js";
import styles from "./catalog.module.css";

const PAGE_SIZE = 60;
const MODES = [["comfortable", "Comfortable"], ["compact", "Compact"], ["list", "List"], ["prices", "Prices"]];
const UNDO_MS = 8000;
const EMPTY = [];

export const NOT_LIVE = {
  paused: "You paused your listing.",
  pending: "Your listing is waiting for approval.",
  expired: "Your subscription has expired.",
  suspended: "Your listing was suspended by EpicMKT.",
  live: "Your subscription is not active.",
};

export default function Catalog() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { itemId: openId } = useParams();
  const query = useMemo(() => parseCatalogQuery(params.toString()), [params]);
  const desktop = useMedia("(min-width: 1024px)");
  const [extras, setExtras] = useState(false);
  const searchRef = useRef(null);
  const [qText, setQText] = useState(query.q);
  const [mode, setModeState] = useState(() => readDevicePref("seller.catalog.view", "comfortable", MODES.map((m) => m[0])));
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState(() => new Set());
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [draft, setDraft] = useState(query);
  const [dialog, setDialog] = useState(() => (location.state?.openImport ? "import" : null));
  const [insightsFor, setInsightsFor] = useState(null);
  const [restocking, setRestocking] = useState(null);
  const [pending, setPending] = useState(() => new Set());
  const [undo, setUndo] = useState(null);
  const undoRef = useRef(null);
  const timerRef = useRef(null);
  const dragId = useRef(null);

  const catalog = useQuery({ queryKey: ["catalog", "items"], queryFn: api.getCatalog });
  const renewNotice = useRenewNotice();
  const signals = useQuery({ queryKey: ["catalog", "signals"], queryFn: api.itemSignals });
  // How old a confirmed price may get before it is flagged: the seller's own Settings choice (14, 30 or 60 days).
  const staleDays = useSettings((st) => st.settings.catalog.price_reminder_days);
  const stats = useQuery({ queryKey: ["catalog", "stats", staleDays], queryFn: () => api.catalogStats(staleDays) });
  const views = useQuery({ queryKey: ["catalog", "views"], queryFn: api.getSavedViews });

  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ["catalog"] }), [qc]);

  // Adding and editing happen on a page of their own. It remembers the filters you came from, and tells this page what happened when it is done.
  const openEditor = useCallback((item) => navigate(item ? `/business/catalog/${item.id}/edit` : productTypesReady() ? "/business/catalog/add" : "/business/catalog/new", { state: { from: location.search } }), [navigate, location.search]);
  useEffect(() => {
    const told = location.state?.notice;
    if (!told) return;
    setNotice(told);
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [location.state, location.pathname, location.search, navigate]);

  const update = useCallback((patch, replace = false) => {
    const next = buildCatalogQuery({ ...query, ...patch });
    setParams(new URLSearchParams(next), { replace });
  }, [query, setParams]);

  useEffect(() => { setQText(query.q); }, [query.q]);
  useEffect(() => {
    if (qText === query.q) return undefined;
    const t = setTimeout(() => update({ q: qText }, true), 250);
    return () => clearTimeout(t);
  }, [qText, query.q, update]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target;
      if (el && (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable || el.closest?.("[data-item-panel]"))) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const queryKey = buildCatalogQuery(query);
  useEffect(() => { setLimit(PAGE_SIZE); }, [queryKey]);

  const now = catalog.dataUpdatedAt || Date.now();
  const rawItems = catalog.data?.items ?? EMPTY;
  const shop = catalog.data?.shop ?? { slug: "", status: "live", live: true, planKey: "standard", itemsLimit: null };
  const items = useMemo(() => rawItems.filter((i) => !pending.has(i.id)), [rawItems, pending]);
  const enriched = useMemo(() => enrichItems(items, signals.data ?? EMPTY, { now }), [items, signals.data, now]);
  const filtered = useMemo(() => runCatalogQuery(enriched, query, now), [enriched, query, now]);
  const summary = useMemo(() => showingSummary(enriched, { shopLive: shop.live }), [enriched, shop.live]);
  const trackerStats = useMemo(() => (stats.data && pending.size === 0 ? statsFromRpc(stats.data) : computeStats(enriched)), [stats.data, pending, enriched]);
  const sections = useMemo(() => sectionsOf(enriched), [enriched]);
  const bounds = useMemo(() => priceBounds(enriched), [enriched]);
  const chips = useMemo(() => activeChips(query), [query]);
  // Out of stock items are not listed to customers. They live in their own section so the live items stay together.
  const liveItems = useMemo(() => filtered.filter((i) => !i.soldOut), [filtered]);
  const goneItems = useMemo(() => filtered.filter((i) => i.soldOut), [filtered]);
  const shown = liveItems.slice(0, limit);
  const idsInOrder = useMemo(() => filtered.map((i) => i.id), [filtered]);
  // Moving works among the live items. Out of stock items keep their slots, so an item that comes back lands where it was.
  const reorderLive = useCallback((fromId, toId, dir) => {
    const live = liveItems.map((i) => i.id);
    const a = live.indexOf(fromId);
    const b = dir ? a + dir : live.indexOf(toId);
    const nextLive = reorderIds(live, a, b);
    if (nextLive === live) return null;
    const queue = [...nextLive];
    const liveSet = new Set(live);
    return idsInOrder.map((id) => (liveSet.has(id) ? queue.shift() : id));
  }, [liveItems, idsInOrder]);
  const canMove = query.sort === "manual" && !hasActiveFilters(query);

  useEffect(() => {
    setSelected((s) => {
      const ids = new Set(items.map((i) => i.id));
      const next = new Set([...s].filter((id) => ids.has(id)));
      return next.size === s.size ? s : next;
    });
  }, [items]);

  const activeTile = useMemo(() => {
    const here = buildCatalogQuery({ ...query, q: "", sort: "manual" });
    return TRACKER.find((t) => buildCatalogQuery({ ...trackerFilter(t.key), sort: "manual" }) === here)?.key ?? null;
  }, [query]);

  const setMode = (m) => {
    setModeState(m);
    storeDevicePref("seller.catalog.view", m);
  };

  const run = useCallback(async (work, okText) => {
    setBusy(true);
    try {
      const out = await work();
      await refresh();
      if (okText) {
        const told = typeof okText === "function" ? okText(out) : okText;
        setNotice(typeof told === "string" ? { tone: "ok", text: told } : told);
      }
      return out;
    } catch (e) {
      setNotice({ tone: "error", text: errorText(e) });
      return undefined;
    } finally {
      setBusy(false);
    }
  }, [refresh]);

  const commitDelete = useCallback(async () => {
    const u = undoRef.current;
    if (!u) return;
    undoRef.current = null;
    clearTimeout(timerRef.current);
    setUndo(null);
    try {
      await api.bulkItems("delete", u.ids);
      setNotice({ tone: "ok", text: `${u.ids.length} ${u.ids.length === 1 ? "item" : "items"} deleted.` });
    } catch (e) {
      setNotice({ tone: "error", text: errorText(e) });
    } finally {
      await refresh();
      setPending(new Set());
    }
  }, [refresh]);

  useEffect(() => () => {
    const u = undoRef.current;
    if (u) {
      clearTimeout(timerRef.current);
      api.bulkItems("delete", u.ids).catch(() => {});
    }
  }, []);

  const startDelete = async (ids) => {
    await commitDelete();
    undoRef.current = { ids };
    setPending(new Set(ids));
    setUndo({ count: ids.length });
    setSelected(new Set());
    timerRef.current = setTimeout(commitDelete, UNDO_MS);
  };

  const undoDelete = () => {
    clearTimeout(timerRef.current);
    undoRef.current = null;
    setUndo(null);
    setPending(new Set());
  };

  const toggleSelect = useCallback((id) => setSelected((s) => {
    const next = new Set(s);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  }), []);

  const lastOpener = useRef(null);
  const goPanel = useCallback((id, replace = false) => navigate({ pathname: `/business/catalog/${id}`, search: location.search }, { replace }), [navigate, location.search]);
  const closePanel = useCallback(() => navigate({ pathname: "/business/catalog", search: location.search }), [navigate, location.search]);
  const openPanel = useCallback((id) => {
    lastOpener.current = id;
    goPanel(id);
  }, [goPanel]);
  const pickCard = useCallback((id) => (selected.size > 0 ? toggleSelect(id) : openPanel(id)), [selected.size, toggleSelect, openPanel]);

  useEffect(() => {
    if (selected.size > 0 && openId) closePanel();
  }, [selected.size]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (openId || !lastOpener.current) return;
    const id = lastOpener.current;
    lastOpener.current = null;
    document.querySelector(`[data-id="${CSS.escape(id)}"] [data-card], [data-id="${CSS.escape(id)}"] button`)?.focus({ preventScroll: true });
  }, [openId]);

  const move = useCallback((id, dir) => {
    const next = reorderLive(id, null, dir);
    if (next) run(() => api.reorderItems(next));
  }, [reorderLive, run]);

  const drag = {
    enabled: canMove && !busy,
    start: (e, id) => {
      dragId.current = id;
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
    },
    over: (e) => { if (dragId.current) e.preventDefault(); },
    drop: (e, id) => {
      e.preventDefault();
      const from = dragId.current;
      dragId.current = null;
      const next = from && from !== id ? reorderLive(from, id, 0) : null;
      if (next) run(() => api.reorderItems(next));
    },
  };

  const handlers = {
    select: toggleSelect,
    open: pickCard,
    edit: openEditor,
    insights: (item) => setInsightsFor(item),
    // The copy is a draft named "<name> (copy)". A failure, including the plan's item limit, shows the same way Add item does.
    duplicate: async (item) => {
      const id = await run(() => api.duplicateItem(item.id));
      if (id) navigate(`/business/catalog/${id}/edit`, { state: { from: location.search, step: "basics", notice: { tone: "ok", text: "Copy added as a draft. Check the details, then publish when ready." } } });
    },
    toggle: (item) => run(() => api.bulkItems(item.visible && !item.draft ? "hide" : "show", [item.id]), item.visible && !item.draft ? "Item hidden." : "Item is now showing."),
    confirm: (item) => run(() => api.bulkItems("confirm_prices", [item.id]), "Price confirmed."),
    move,
    soldOut: (item) => run(() => api.itemStock(item.id, "sold_out"), `${item.name} is out of stock. Customers no longer see it.`),
    restock: (item) => {
      if (item.trackStock) setRestocking(item);
      else run(() => api.itemStock(item.id, "restock"), `${item.name} is back in stock. Customers can see it again.`);
    },
  };

  const panelItem = openId ? enriched.find((i) => i.id === openId) ?? null : null;
  const navIds = useMemo(() => [...liveItems, ...goneItems].map((i) => i.id), [liveItems, goneItems]);
  const panelCtx = {
    item: panelItem,
    shop,
    navIds,
    busy,
    notice,
    handlers,
    startDelete,
    onClose: closePanel,
    onStep: (id) => goPanel(id, true),
    suspendedText: NOT_LIVE.suspended,
    loading: false,
    error: "",
    retry: () => catalog.refetch(),
  };

  const selectedIds = [...selected];
  const selectedItems = enriched.filter((i) => selected.has(i.id));

  const onBulk = async (action) => {
    if (action === "hide") run(() => api.bulkItems("hide", selectedIds), (r) => `${r.affected} hidden.`);
    else if (action === "show") {
      // Publish what can be published; the ones the database refuses stay as they are, stay selected, and are listed with why and a way in.
      const names = new Map(enriched.map((i) => [i.id, i.name]));
      run(async () => {
        const r = await api.bulkItems("show", selectedIds, { skipBlocked: true });
        const held = Array.isArray(r.blocked) ? r.blocked : [];
        if (held.length) setSelected(new Set(held.map((b) => b.id)));
        return r;
      }, (r) => {
        const held = Array.isArray(r.blocked) ? r.blocked : [];
        if (!held.length) return `${r.affected} now showing.`;
        return {
          tone: r.affected > 0 ? "ok" : "error",
          text: `${r.affected} now showing. ${held.length} not published, they are still hidden:`,
          links: held.map((b) => ({
            id: b.id,
            name: names.get(b.id) ?? "Item",
            why: (b.blockers ?? []).map((k) => k.message ?? k.label).filter(Boolean).slice(0, 2).join(". "),
          })),
        };
      });
    }
    else if (action === "confirm") run(() => api.bulkItems("confirm_prices", selectedIds), (r) => `${r.affected} prices confirmed.`);
    else if (action === "delete") startDelete(selectedIds);
    else setDialog(action);
  };

  const applyBulk = async (work, text) => {
    const out = await work();
    await refresh();
    setNotice({ tone: "ok", text: text(out) });
    setDialog(null);
    setSelected(new Set());
  };

  const openSheet = () => { setDraft(query); setSheet(true); };

  const filterNode = (q, onChange) => <FilterPanel query={q} onChange={onChange} sections={sections} bounds={bounds} />;

  const limitText = `${enriched.length} ${enriched.length === 1 ? "item" : "items"} listed. No limit.`;
  const cards = mode !== "list" && mode !== "prices";
  const modesNode = (
    <div className={styles.modes} role="group" aria-label="View mode">
      {MODES.map(([key, label]) => <button key={key} type="button" className={styles.modeBtn} aria-pressed={mode === key} onClick={() => setMode(key)}>{label}</button>)}
    </div>
  );

  if (catalog.isLoading) return <div className={styles.page}><p className={ui.muted} role="status">Loading your listings.</p></div>;
  if (catalog.isError) return <div className={styles.page}><div className={`${ui.banner} ${ui.tone_danger}`} role="alert"><h2>We could not load your listings</h2><p>{errorText(catalog.error)}</p></div></div>;

  return (
    <div className={styles.page} data-panel={openId ? "open" : undefined}>
      <header className={styles.head}>
        <div className={styles.headTitle}>
          <h1>My listings</h1>
          <p className={ui.muted}>{limitText}</p>
        </div>
        <div className={styles.headActions}>
          <button type="button" className={`${styles.primary} ${styles.addBtn}`} onClick={() => openEditor(null)}>Add item</button>
          <Link className={`${styles.ghost} ${styles.rect}`} to="/business/catalog/merge">Combine similar</Link>
          <button type="button" className={`${styles.ghost} ${styles.rect}`} onClick={() => setDialog("share")} disabled={enriched.length === 0}>Share catalogue</button>
          <button type="button" className={`${styles.ghost} ${styles.rect}`} onClick={() => setDialog("import")}>Import items{shop.planKey !== "premium" ? <>{" "}<span className={styles.planTag}>(Premium)</span></> : ""}</button>
        </div>
      </header>

      {/* Not live because the subscription expired: the renew reminder above the page already says so, with the Renew button. */}
      {!shop.live && !(renewNotice?.id === "expired" && (shop.status === "live" || shop.status === "expired")) && (
        <div className={`${ui.banner} ${ui.tone_danger}`} data-testid="shop-not-live">
          <h2>Your shop is not live</h2>
          <p>{NOT_LIVE[shop.status] ?? NOT_LIVE.live} No items are showing to customers until it is live again. You can keep editing your items.</p>
          {/* Not live because the subscription ran out: the way back is to renew. */}
          {shop.status === "live" || shop.status === "expired"
            ? <p><Link className={ui.btn} to="/business/subscription">Renew now</Link></p>
            : <p><Link className={ui.link} to="/business/subscription">Open subscription</Link></p>}
        </div>
      )}

      <section className={styles.summary} aria-label="Showing to customers" data-testid="showing-summary">
        <strong>{summary.text}</strong>
        {summary.reasons.length > 0 && <span className={styles.summaryReasons}>{summary.reasons.map((r) => r.label).join(". ")}.</span>}
      </section>

      {enriched.length > 0 && <Tracker stats={trackerStats} activeKey={activeTile} onPick={(key) => update({ ...trackerFilter(key), sort: query.sort })} />}

      {enriched.length === 0 ? (
        <section className={styles.empty} data-testid="empty-start">
          <h2>Add your first item</h2>
          <ol>
            <li>Add an item with a name, price and availability.</li>
            <li>Items start as drafts. Choose Show when you are ready.</li>
            <li>Customers then see it on your page and can call or WhatsApp you.</li>
          </ol>
          <div className={styles.headActions}>
            <button type="button" className={styles.primary} onClick={() => openEditor(null)}>Add your first item</button>
            <button type="button" className={styles.ghost} onClick={() => setDialog("import")}>Import from a spreadsheet{shop.planKey !== "premium" ? " (Premium)" : ""}</button>
          </div>
        </section>
      ) : (
        <div className={styles.layout}>
          {desktop && <aside className={styles.side} aria-label="Filters">{filterNode(query, (patch) => update(patch))}</aside>}
          <div className={styles.main}>
            <div className={styles.toolbar} role="search">
              <label className={styles.searchBox}>
                <span className={styles.sr}>Search listings</span>
                <input
                  ref={searchRef}
                  className={styles.text}
                  type="search"
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  placeholder={window.matchMedia?.("(pointer: coarse)").matches ? "Search name, tags, section" : "Search name, tags, section. Press / to focus"}
                  aria-label="Search listings"
                  maxLength={100}
                />
              </label>
              <label className={styles.stackInline}>
                <span className={styles.sr}>Sort</span>
                <select className={styles.select} value={query.sort} onChange={(e) => update({ sort: e.target.value })} aria-label="Sort">
                  {SORT_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                </select>
              </label>
              {desktop && modesNode}
              {!desktop && <button type="button" className={styles.ghost} onClick={openSheet}>Filters{filterCount(query) ? ` (${filterCount(query)})` : ""}</button>}
              {/* Phones: the layout buttons and saved views are one tap away, so search, sort and the items come first. */}
              {!desktop && (
                <button type="button" className={styles.ghost} aria-expanded={extras} aria-controls="catalog-more-options" onClick={() => setExtras((v) => !v)}>
                  {extras ? "Fewer options" : "More options"}
                </button>
              )}
            </div>

            {(desktop || extras) && (
              <div id="catalog-more-options" className={styles.extras}>
                {!desktop && (
                  <div className={styles.moreRow}>
                    <span className={styles.moreLabel}>View</span>
                    {modesNode}
                  </div>
                )}
                <SavedViews
                  views={views.data ?? EMPTY}
                  currentQuery={buildCatalogQuery(query)}
                  onApply={(q) => setParams(new URLSearchParams(q))}
                  onSave={async (next) => { await api.saveSavedViews(next); await qc.invalidateQueries({ queryKey: ["catalog", "views"] }); }}
                />
              </div>
            )}

            <div className={styles.resultBar}>
              <span data-testid="result-count" aria-live="polite">{filtered.length} of {enriched.length} {enriched.length === 1 ? "item" : "items"}</span>
              {chips.length > 0 && (
                <ul className={styles.activeChips} aria-label="Active filters">
                  {chips.map((c) => (
                    <li key={c.id}><button type="button" className={styles.chipBtn} onClick={() => update(c.patch)} aria-label={`Remove filter ${c.label}`}>{c.label} <span aria-hidden="true">x</span></button></li>
                  ))}
                  <li><button type="button" className={styles.ghost} onClick={() => update(clearFilters(query))}>Clear all</button></li>
                </ul>
              )}
            </div>

            {selected.size > 0 && (
              <BulkBar
                count={selected.size}
                total={filtered.length}
                allSelected={filtered.length > 0 && filtered.every((i) => selected.has(i.id))}
                busy={busy}
                onSelectAll={() => setSelected(new Set(filtered.map((i) => i.id)))}
                onClear={() => setSelected(new Set())}
                onAction={onBulk}
              />
            )}

            {enriched.some((i) => i.draft) && (
              <p className={styles.ok} data-testid="finish-banner">
                {enriched.filter((i) => i.draft).length} {enriched.filter((i) => i.draft).length === 1 ? "item is" : "items are"} still drafts. <Link to="/business/catalog/add#to-finish" state={{ from: location.search }}>See what is missing</Link>
              </p>
            )}
            {notice && <p className={notice.tone === "error" ? ui.error : styles.ok} role={notice.tone === "error" ? "alert" : "status"}>{notice.text}</p>}
            {notice?.links?.length > 0 && (
              <ul data-testid="not-published" aria-label="Items not published">
                {notice.links.map((l) => (
                  <li key={l.id}>
                    <Link to={`/business/catalog/${l.id}/edit`} state={{ from: location.search, step: "basics" }}>{l.name}</Link>
                    {l.why ? `: ${l.why}` : ""}
                  </li>
                ))}
              </ul>
            )}
            {undo && (
              <p className={styles.undo} role="status" data-testid="undo-bar">
                {undo.count} {undo.count === 1 ? "item" : "items"} deleted.
                <button type="button" className={styles.ghost} onClick={undoDelete}>Undo</button>
              </p>
            )}

            {filtered.length > 0 && mode === "prices" ? (
              <PriceTable items={filtered} refresh={refresh} />
            ) : filtered.length === 0 ? (
              <section className={styles.empty} data-testid="empty-results">
                <h2>No items match</h2>
                <p>Try different words, or clear the filters to see all {enriched.length} items.</p>
                <button type="button" className={styles.primary} onClick={() => update({ ...clearFilters(query), q: "" })}>Clear filters</button>
              </section>
            ) : (
              <>
                {liveItems.length > 0 && (
                  <>
                    <ul className={`${cards ? styles.grid : styles.list} ${mode === "compact" ? styles.compact : ""}`} data-mode={mode} data-testid="listing-grid">
                      {shown.map((item, i) => {
                        const Row = cards ? ListingCard : ListRow;
                        return (
                          <Row
                            key={item.id}
                            item={item}
                            selected={selected.has(item.id)}
                            handlers={handlers}
                            canMove={canMove}
                            current={item.id === openId}
                            isFirst={i === 0}
                            isLast={i === liveItems.length - 1}
                            busy={busy}
                            drag={drag}
                          />
                        );
                      })}
                    </ul>
                    {liveItems.length > shown.length && (
                      <div className={styles.more}>
                        <p className={ui.muted}>Showing {shown.length} of {liveItems.length}</p>
                        <button type="button" className={styles.ghost} onClick={() => setLimit((l) => l + PAGE_SIZE)}>Show {Math.min(PAGE_SIZE, liveItems.length - shown.length)} more</button>
                      </div>
                    )}
                  </>
                )}

                {goneItems.length > 0 && (
                  <section className={styles.gone} aria-labelledby="gone-title" data-testid="out-of-stock-section">
                    <h2 id="gone-title">Out of stock <span className={styles.goneCount}>{goneItems.length}</span></h2>
                    <p className={ui.muted}>Customers cannot see these. When you have more, choose Back in stock and they are listed again, in the same place.</p>
                    <ul className={`${cards ? styles.grid : styles.list} ${mode === "compact" ? styles.compact : ""}`} data-mode={mode} data-testid="out-of-stock-grid">
                      {goneItems.map((item) => {
                        const Row = cards ? ListingCard : ListRow;
                        return <Row key={item.id} item={item} current={item.id === openId} selected={selected.has(item.id)} handlers={handlers} canMove={false} isFirst isLast busy={busy} drag={{ ...drag, enabled: false }} />;
                      })}
                    </ul>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* The numbers come after the items: the items are what a seller opens this page for. */}
      {shop.live && <PerformancePanel title="How customers found you" />}

      <Modal
        open={sheet && !desktop}
        onClose={() => setSheet(false)}
        title="Filters"
        labelId="filters-title"
        sheet
        footer={
          <>
            <button type="button" className={styles.ghost} onClick={() => setDraft(clearFilters(draft))}>Reset</button>
            <button type="button" className={styles.primary} onClick={() => { update(draft); setSheet(false); }}>Apply</button>
          </>
        }
      >
        {filterNode(draft, (patch) => setDraft((d) => ({ ...d, ...patch })))}
      </Modal>

      {dialog === "prices" && <PriceDialog open items={selectedItems} onClose={() => setDialog(null)} onApply={(percent) => applyBulk(() => api.bulkItems("price_percent", selectedIds, { percent }), (r) => `${r.affected} prices changed.`)} />}
      {dialog === "section" && <SectionDialog open sections={sections} onClose={() => setDialog(null)} onApply={(section) => applyBulk(() => api.bulkItems("move_section", selectedIds, { section }), (r) => `${r.affected} moved.`)} />}
      {dialog === "type" && <TypeDialog open count={selectedItems.length} untyped={selectedItems.filter((i) => !i.productTypeId).length} onClose={() => setDialog(null)} onApply={(typeId) => applyBulk(() => api.setItemTypes(selectedItems.filter((i) => !i.productTypeId).map((i) => i.id), typeId), setTypeReport)} />}
      {dialog === "availability" && <AvailabilityDialog open onClose={() => setDialog(null)} onApply={(availability) => applyBulk(() => api.bulkItems("set_availability", selectedIds, { availability }), (r) => `${r.affected} updated.`)} />}
      {dialog === "share" && <ShareDialog open onClose={() => setDialog(null)} items={enriched} shop={shop} makePdf={async (opts, file) => (await import("../../../lib/cataloguePdf.js")).downloadCataloguePdf(opts, file)} buildPdf={async (opts) => (await import("../../../lib/cataloguePdf.js")).buildCataloguePdf(opts)} />}
      {insightsFor && <ItemInsights item={insightsFor} onClose={() => setInsightsFor(null)} />}
      {dialog === "import" && (
        <ImportDialog
          open
          premium={shop.planKey === "premium"}
          remaining={500}
          onClose={() => setDialog(null)}
          onImport={async (rows) => {
            const out = await api.importItems(rows);
            await refresh();
            const skipped = Array.isArray(out.skipped) ? out.skipped : [];
            const rowsOf = (list) => list.slice(0, 5).map((k) => k.row).join(", ") + (list.length > 5 ? " and more" : "");
            const typeSkips = skipped.filter((k) => k.error === "type_not_allowed" || k.error === "unknown_product_type");
            const detailSkips = skipped.filter((k) => !typeSkips.includes(k));
            const was = (list) => (list.length === 1 ? "row was" : "rows were");
            const fix = skipped.length === 1 ? "it" : "them";
            const why = [
              detailSkips.length ? `${detailSkips.length} ${was(detailSkips)} skipped because a detail was not valid (row ${rowsOf(detailSkips)})` : "",
              typeSkips.length ? `${typeSkips.length} ${was(typeSkips)} skipped because your shop cannot sell that type (row ${rowsOf(typeSkips)})` : "",
            ].filter(Boolean).join(". ");
            setNotice({
              tone: skipped.length ? "error" : "ok",
              text: `${out.created} items imported as drafts.${skipped.length ? ` ${why}. Fix ${fix} and import again.` : ""}`,
            });
            setDialog(null);
          }}
        />
      )}
      <RestockDialog
        open={restocking !== null}
        item={restocking}
        onClose={() => setRestocking(null)}
        onApply={async (count) => {
          await api.itemStock(restocking.id, "restock", count);
          await refresh();
          setNotice({ tone: "ok", text: `${restocking.name} is back in stock. Customers can see it again.` });
          setRestocking(null);
        }}
      />
      <Outlet context={panelCtx} />
    </div>
  );
}
