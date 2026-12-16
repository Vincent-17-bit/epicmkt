import { shopCurrency as cur } from "../../../lib/priceEntry.js";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildChanges, changeCount, formatKes, outcome, rowRules, toRows, undoRows } from "@epicmkt/shared";
import * as api from "../../../api/index.js";
import { errorText } from "../../../lib/errors.js";
import Modal from "./Modal.jsx";
import catalog from "./catalog.module.css";
import styles from "./PriceTable.module.css";

const plain = (n) => (n === null || n === undefined ? "" : String(n));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const Row = memo(function Row({ item, draft, error, failure, onPrice, onStock, onEnter }) {
  const rules = rowRules(item);
  const inStock = draft?.inStock ?? rules.stock.inStock;
  const changed = Boolean(draft) && (draft.price !== undefined || draft.inStock !== undefined);
  const noteId = `pt-note-${item.id}`;
  const note = error || failure;
  return (
    <tr className={`${styles.row} ${changed ? styles.changed : ""}`} data-id={item.id}>
      <th scope="row" className={styles.name}>
        <span>{item.name}</span>
        {item.section && <small>{item.section}</small>}
      </th>
      <td className={styles.priceCell}>
        {rules.price.editable ? (
          <label className={styles.priceLabel}>
            <span className={styles.cur} aria-hidden="true">{cur()}</span>
            <input
              className={styles.input}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              data-price={item.id}
              value={draft?.price ?? plain(item.price)}
              onChange={(e) => onPrice(item.id, e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onEnter(item.id); } }}
              aria-label={`Price for ${item.name}`}
              aria-invalid={Boolean(error)}
              aria-describedby={note ? noteId : undefined}
            />
          </label>
        ) : (
          <span className={styles.locked}>
            {item.price !== null && item.price !== undefined ? formatKes(item.price) : "No price"}
            <small>{rules.price.reason}</small>
          </span>
        )}
      </td>
      <td className={styles.stockCell}>
        {rules.stock.editable ? (
          <button
            type="button"
            role="switch"
            aria-checked={inStock}
            aria-label={`In stock: ${item.name}`}
            className={`${styles.switch} ${inStock ? styles.on : ""}`}
            onClick={() => onStock(item.id, !inStock)}
          >
            {inStock ? "In stock" : "Out of stock"}
          </button>
        ) : (
          <span className={styles.locked}>
            {rules.stock.inStock ? "In stock" : "Out of stock"}
            <small>{rules.stock.reason}</small>
          </span>
        )}
      </td>
      {note && <td className={styles.note} id={noteId} role={error ? undefined : "alert"}>{note}</td>}
    </tr>
  );
});

export default function PriceTable({ items, refresh }) {
  const [drafts, setDrafts] = useState(() => new Map());
  const [failures, setFailures] = useState(() => new Map());
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);
  const [undo, setUndo] = useState(null);
  const [problem, setProblem] = useState("");
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const { changes, errors } = useMemo(() => buildChanges(items, drafts), [items, drafts]);
  const count = changeCount(changes);

  const patch = useCallback((id, part) => {
    setReport(null);
    setProblem("");
    setFailures((f) => {
      if (!f.has(id)) return f;
      const next = new Map(f);
      next.delete(id);
      return next;
    });
    setDrafts((d) => {
      const next = new Map(d);
      const merged = { ...next.get(id), ...part };
      const item = itemsRef.current.find((i) => i.id === id);
      const rules = item ? rowRules(item) : null;
      if (rules && merged.price !== undefined && merged.price.trim() === plain(item.price)) delete merged.price;
      if (rules && merged.inStock !== undefined && merged.inStock === rules.stock.inStock) delete merged.inStock;
      if (merged.price === undefined && merged.inStock === undefined) next.delete(id);
      else next.set(id, merged);
      return next;
    });
  }, []);
  const onPrice = useCallback((id, price) => patch(id, { price }), [patch]);
  const onStock = useCallback((id, inStock) => patch(id, { inStock }), [patch]);
  const onEnter = useCallback((id) => {
    const inputs = [...document.querySelectorAll("[data-price]")];
    const at = inputs.findIndex((el) => el.dataset.price === id);
    inputs[at + 1]?.focus();
    inputs[at + 1]?.select();
  }, []);

  useEffect(() => {
    const warn = (e) => { if (drafts.size > 0) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [drafts.size]);

  const discard = () => {
    setDrafts(new Map());
    setFailures(new Map());
    setReport(null);
    setProblem("");
  };

  const send = async (rows, ids) => api.bulkItems("set_rows", ids, { rows });

  const save = async () => {
    const sent = changes;
    setBusy(true);
    setProblem("");
    try {
      const res = await send(toRows(sent), sent.map((c) => c.id));
      const out = outcome(sent, res);
      const failedIds = new Set(out.failed.map((f) => f.id));
      setDrafts((d) => {
        const next = new Map(d);
        sent.forEach((c) => { if (!failedIds.has(c.id)) next.delete(c.id); });
        return next;
      });
      setFailures(new Map(out.failed.map((f) => [f.id, f.text])));
      setUndo(res.applied?.length ? { rows: undoRows(res.applied), count: res.applied.length } : null);
      setReport({ saved: out.saved, failed: out.failed, undone: false });
      setReview(false);
      setBusy(false);
      await refresh();
    } catch (e) {
      setProblem(`Nothing was saved. ${errorText(e)}`);
      setReview(false);
    } finally {
      setBusy(false);
    }
  };

  const undoLast = async () => {
    const u = undo;
    if (!u) return;
    setBusy(true);
    setProblem("");
    try {
      const res = await send(u.rows, u.rows.map((r) => r.id));
      const names = new Map(itemsRef.current.map((i) => [i.id, i.name]));
      const failed = (res.failed ?? []).map((f) => ({ id: f.id, name: names.get(f.id) ?? "Item", text: outcome([], { failed: [f] }).failed[0].text }));
      setUndo(null);
      setReport({ saved: res.affected ?? 0, failed, undone: true });
      setBusy(false);
      await refresh();
    } catch (e) {
      setProblem(`The undo did not go through. ${errorText(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const invalid = errors.size;

  return (
    <section className={styles.wrap} aria-label="Prices and stock" data-testid="price-table" data-dirty={drafts.size > 0 ? "" : undefined}>
      <div className={styles.bar}>
        <p className={styles.hint} id="pt-help">
          Change prices and stock below, then review and save them all at once. Enter moves to the next price.
        </p>
        <div className={styles.actions}>
          <button type="button" className={catalog.ghost} onClick={discard} disabled={drafts.size === 0 || busy}>Discard</button>
          <button type="button" className={catalog.primary} onClick={() => setReview(true)} disabled={count === 0 || invalid > 0 || busy}>
            {count > 0 ? `Review ${plural(count, "change", "changes")}` : "Review changes"}
          </button>
        </div>
      </div>

      <div className={styles.status} aria-live="polite">
        {invalid > 0 && <p className={catalog.err}>{plural(invalid, "price needs", "prices need")} fixing before you can save.</p>}
        {report && (
          <p className={styles.done} role="status" data-testid="save-report">
            {report.undone ? "Undone" : "Saved"}: {plural(report.saved, "item", "items")} {report.undone ? "put back" : "updated"}.
            {undo && !report.undone && <button type="button" className={catalog.ghost} onClick={undoLast} disabled={busy}>Undo</button>}
          </p>
        )}
      </div>
      {report?.failed.length > 0 && (
        <div className={styles.failed} role="alert" data-testid="save-failures">
          <p>{plural(report.failed.length, "item was", "items were")} not {report.undone ? "put back" : "saved"}. The rest {report.undone ? "were" : "are"} done.</p>
          <ul>{report.failed.map((f) => <li key={f.id}><strong>{f.name}</strong>: {f.text}</li>)}</ul>
        </div>
      )}
      {problem && <p className={catalog.err} role="alert">{problem}</p>}

      <table className={styles.table} aria-describedby="pt-help">
        <thead>
          <tr><th scope="col">Item</th><th scope="col">Price</th><th scope="col">Stock</th></tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <Row key={item.id} item={item} draft={drafts.get(item.id)} error={errors.get(item.id)} failure={failures.get(item.id)} onPrice={onPrice} onStock={onStock} onEnter={onEnter} />
          ))}
        </tbody>
      </table>

      <Modal
        open={review}
        onClose={() => !busy && setReview(false)}
        title="Review changes"
        labelId="pt-review-title"
        wide
        footer={
          <>
            <button type="button" className={catalog.ghost} onClick={() => setReview(false)} disabled={busy}>Keep editing</button>
            <button type="button" className={catalog.primary} onClick={save} disabled={busy || count === 0}>
              {busy ? "Saving..." : `Save ${plural(count, "change", "changes")}`}
            </button>
          </>
        }
      >
        <p className={catalog.hint}>Nothing is saved until you confirm. If a row cannot be saved, the others still are, and you can undo the save.</p>
        <div className={catalog.tableWrap}>
          <table className={catalog.table} data-testid="review-table">
            <thead><tr><th>Item</th><th>Price</th><th>Stock</th></tr></thead>
            <tbody>
              {changes.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>{c.price ? `${formatKes(c.price.from)} to ${formatKes(c.price.to)}` : "No change"}</td>
                  <td>{c.stock ? `${c.stock.from ? "In stock" : "Out"} to ${c.stock.to ? "in stock" : "out"}` : "No change"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </section>
  );
}
