import { useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { demandCsv, demandSuggestion, filterLabel } from "@epicmkt/shared";
import { api } from "../../api/index.js";
import Button from "../../components/Button.jsx";
import LoadError from "../../components/LoadError.jsx";
import { downloadCsv } from "../../components/DataTable/csv.js";
import { usePermissions } from "../../hooks/usePermissions.js";
import "../../styles/pages/demand.css";

const PERIODS = [7, 30];
const readable = (id) => (id ? String(id).replace(/[-_]+/g, " ").replace(/^./, (c) => c.toUpperCase()) : "No product type");

/** What shoppers chose and could not buy, biggest first, with the shops they were looking at and a way to ask those shops to stock it. */
export default function DemandPage() {
  const uid = useId();
  const [period, setPeriod] = useState(7);
  const [category, setCategory] = useState("");
  const cats = useQuery({ queryKey: ["admin-categories"], queryFn: () => api.listCategories() });
  const types = useQuery({ queryKey: ["admin-product-type-names"], queryFn: () => api.listProductTypes(), retry: false });
  const q = useQuery({ queryKey: ["admin-unmet-demand", period, category], queryFn: () => api.getUnmetDemand(period, category || null) });
  const names = useMemo(() => Object.fromEntries((cats.data ?? []).map((c) => [c.id, c.name])), [cats.data]);
  const typeNames = useMemo(() => Object.fromEntries((types.data ?? []).map((t) => [t.id, t.name])), [types.data]);
  const rows = q.data?.rows ?? [];
  const top = Math.max(1, ...rows.map((r) => r.count));
  const shops = new Set(rows.flatMap((r) => (r.shops ?? []).map((s) => s.id))).size;

  const download = () => downloadCsv(`unmet-demand-${period}d.csv`, demandCsv(rows, { period, names }).replace(/^\uFEFF/, ""));

  return (
    <section className="panel demand" aria-labelledby={`${uid}-t`}>
      <div className="panel__header"><h2 className="heading-sm" id={`${uid}-t`}>Unmet demand</h2></div>
      <details className="demand__how">
        <summary>How this works</summary>
        <ol>
          <li>A shopper picks an option on a product (a size, colour, storage) that the shop does not sell.</li>
          <li>They tap “tell the seller”. One shopper counts once a day; no name or number is kept.</li>
          <li>It shows here, biggest first. Ask the shops to stock it, and shoppers find it next time.</li>
        </ol>
      </details>
      <div className="kit-row">
        <label className="field">Period
          <select value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
            {PERIODS.map((d) => <option key={d} value={d}>Last {d} days</option>)}
          </select>
        </label>
        <label className="field">Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <Button onClick={download} disabled={rows.length === 0}>Download CSV</Button>
      </div>

      {q.isError ? <LoadError onRetry={() => q.refetch()} /> : null}
      {q.isPending ? <p className="muted" role="status">Loading…</p> : null}
      {q.data && rows.length === 0 ? (
        <p className="demand__empty">Nothing was asked for in the last {period} days{category ? " in this category" : ""}. That is normal until shoppers use “tell the seller” on a product.{period === 7 ? " Try the last 30 days." : ""}</p>
      ) : null}
      {rows.length > 0 ? (
        <>
          <dl className="demand__stats">
            <div><dt>Asks</dt><dd>{q.data.total}</dd></div>
            <div><dt>Different things</dt><dd>{rows.length}</dd></div>
            <div><dt>Shops involved</dt><dd>{shops}</dd></div>
          </dl>
          <ol className="demand__list" aria-label="Most asked first">
            {rows.map((r) => (
              <Ask key={`${r.categoryId}-${r.productTypeId}-${filterLabel(r.filters)}`} row={r} share={r.count / top}
                category={names[r.categoryId] ?? readable(r.categoryId)} type={typeNames[r.productTypeId] ?? readable(r.productTypeId)} />
            ))}
          </ol>
        </>
      ) : null}
    </section>
  );
}

function Ask({ row, share, category, type }) {
  const { can } = usePermissions();
  const wanted = filterLabel(row.filters);
  const draft = (shop) => `Hello ${shop.name}, shoppers on EpicMKT looked for ${wanted} (${type}) and did not find it in your shop. ${demandSuggestion(row.filters) ?? ""} If you have it, please add it.`;
  return (
    <li className="demand__card">
      <div className="demand__top">
        <div>
          <h3 className="heading-flow">{wanted}</h3>
          <p className="muted">{category} · {type}</p>
        </div>
        <p className="demand__count"><strong>{row.count}</strong> {row.count === 1 ? "shopper" : "shoppers"}</p>
      </div>
      <div className="demand__bar" aria-hidden="true"><span style={{ inlineSize: `${Math.round(share * 100)}%` }} /></div>
      <ul className="demand__shops" aria-label={`Shops asked for ${wanted}`}>
        {(row.shops ?? []).map((shop) => (
          <li key={shop.id}>
            <span><Link to={`/admin/businesses/${shop.id}`}>{shop.name}</Link> <span className="muted">({shop.count})</span></span>
            {can("messages.send") ? (
              <Link className="admin-button admin-button--sm secondary-button" aria-label={`Ask ${shop.name} to stock ${wanted}`} to={`/admin/messages?business=${shop.id}&draft=${encodeURIComponent(draft(shop))}`}>Ask to stock</Link>
            ) : null}
          </li>
        ))}
      </ul>
    </li>
  );
}
