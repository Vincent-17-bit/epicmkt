import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api/index.js";
import Button from "../../components/Button.jsx";
import LoadError from "../../components/LoadError.jsx";

const ERRORS = {
  publish_blocked: "That type needs details this item does not have yet (for example ingredients). Pick a type without required details, or leave it for the seller.",
  unknown_product_type: "Pick a product type.",
  review_closed: "Someone already answered this one.",
  review_not_found: "This item is no longer in the list.",
  forbidden: "You do not have permission to change product types."
};
const message = (e) => ERRORS[e?.code ?? e?.message] ?? "Could not save. Try again.";
const STATUSES = [["pending", "Waiting"], ["resolved", "Done"], ["dismissed", "Left for the seller"]];
const REASONS = {
  no_match: "No type matched the name.",
  several_match: "Several types matched the name.",
  needs_details: "A type matched, but the item is missing details that type requires."
};

/**
 * Live items that have no product type. The backfill (scripts/product-type-backfill.mjs) queues here everything it could not type on
 * its own; pick the right type, or leave it for the seller (the seller form asks for a type the next time they edit the item).
 */
export default function NeedsTypePage() {
  const uid = useId();
  const qc = useQueryClient();
  const [status, setStatus] = useState("pending");
  const [notice, setNotice] = useState(null);
  const list = useQuery({ queryKey: ["admin-item-type-review", status], queryFn: () => api.listItemTypeReview(status) });
  const types = useQuery({ queryKey: ["admin-request-types"], queryFn: () => api.listRequestTypes() });
  const answer = useMutation({
    mutationFn: ({ itemId, typeId, dismiss }) => (dismiss ? api.dismissItemTypeReview(itemId, null) : api.resolveItemTypeReview(itemId, typeId)),
    onSuccess: (_, v) => { setNotice({ ok: true, text: v.dismiss ? "Left for the seller to fix." : "Type set. The item stays live." }); qc.invalidateQueries({ queryKey: ["admin-item-type-review"] }); },
    onError: (e) => setNotice({ ok: false, text: message(e) })
  });
  const rows = list.data ?? [];

  return (
    <section className="panel" aria-labelledby={`${uid}-t`}>
      <div className="panel__header"><h1 className="heading-sm" id={`${uid}-t`}>Items needing a type</h1></div>
      <p className="muted">Every live item must have a product type so search can find it. These are live items the automatic backfill could not type safely. Choosing a type does not hide the item.</p>
      <div className="kit-row">
        <label className="field">Show
          <select value={status} onChange={(e) => { setStatus(e.target.value); setNotice(null); }}>
            {STATUSES.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
          </select>
        </label>
      </div>
      <p role="status" className={notice?.ok ? "muted" : "error-text"}>{notice?.text}</p>
      {list.isError ? <LoadError onRetry={() => list.refetch()} /> : null}
      {list.isPending ? <p className="muted" role="status">Loading…</p> : null}
      {list.data && rows.length === 0 ? <p className="muted">Nothing here.</p> : null}
      {rows.length > 0 ? (
        <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
          {rows.map((r) => <Entry key={r.itemId} entry={r} types={types.data ?? []} busy={answer.isPending} onAnswer={(a) => answer.mutate({ itemId: r.itemId, ...a })} />)}
        </ul>
      ) : null}
    </section>
  );
}

function Entry({ entry: r, types, onAnswer, busy }) {
  const id = useId();
  const [typeId, setTypeId] = useState(r.candidates?.length === 1 ? r.candidates[0] : "");
  const nameOf = (tid) => types.find((t) => t.id === tid)?.name ?? tid;
  // Candidates first, so the likely types are at the top of the list.
  const ordered = [...types].sort((a, b) => Number((r.candidates ?? []).includes(b.id)) - Number((r.candidates ?? []).includes(a.id)));
  return (
    <li className="panel" aria-labelledby={`${id}-n`}>
      <h2 className="heading-sm" id={`${id}-n`}>{r.itemName}</h2>
      <p className="muted">
        From <Link to={`/admin/businesses/${r.businessId}`}>{r.businessName}</Link> · {REASONS[r.reason] ?? r.reason}
        {r.candidates?.length > 0 ? ` Candidates: ${r.candidates.map(nameOf).join(", ")}.` : ""}
      </p>
      {r.status !== "pending" ? (
        <p><span className="status-pill">{r.status === "resolved" ? "Done" : "Left for the seller"}</span>{r.typeId ? ` as ${nameOf(r.typeId)}` : ""}</p>
      ) : (
        <div className="kit-row">
          <label className="field">Product type
            <select value={typeId} onChange={(e) => setTypeId(e.target.value)}>
              <option value="">Choose a type</option>
              {ordered.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <Button variant="primary" disabled={!typeId || busy} onClick={() => onAnswer({ typeId })}>Set type</Button>
          <Button disabled={busy} onClick={() => onAnswer({ dismiss: true })}>Leave for the seller</Button>
        </div>
      )}
    </li>
  );
}
