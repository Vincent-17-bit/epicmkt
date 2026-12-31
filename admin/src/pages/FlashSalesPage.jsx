import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/index.js";
import Button from "../components/Button.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import { useToast } from "../components/Toast.jsx";
import { usePermissions } from "../hooks/usePermissions.js";
import { describeError } from "../lib/systemStatus.js";
import { stamp } from "../lib/time.js";
import ExtendSaleDialog from "./ExtendSaleDialog.jsx";

const STATUSES = [["", "All"], ["live", "Live"], ["scheduled", "Scheduled"], ["ended", "Ended"]];
const REASONS = { time: "Ended on time", seller: "Ended by seller", admin: "Stopped by admin", item_removed: "Item removed", subscription: "Listing not active" };
const RUNNING = ["live", "scheduled"];

export default function FlashSalesPage() {
  const { can, why } = usePermissions();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState("");
  // { kind: "end" | "extend" | "delete", sale }
  const [open, setOpen] = useState(null);
  const [error, setError] = useState("");

  const { data = [], isLoading, isError, error: loadError, refetch } = useQuery({
    queryKey: ["admin-flash-sales", status],
    queryFn: () => api.listFlashSales({ status }),
    refetchInterval: 30_000,
  });

  const act = (kind, sale) => { setError(""); setOpen({ kind, sale }); };
  const close = () => setOpen(null);
  const handlers = (message) => ({
    onSuccess: () => {
      close();
      toast.push({ message });
      queryClient.invalidateQueries({ queryKey: ["admin-flash-sales"] });
    },
    onError: (failure) => setError(failure.message),
  });

  const end = useMutation({ mutationFn: api.endFlashSale, ...handlers("Flash sale ended. The seller has been notified.") });
  const extend = useMutation({ mutationFn: api.extendFlashSale, ...handlers("Flash sale extended.") });
  const remove = useMutation({ mutationFn: api.deleteFlashSale, ...handlers("Flash sale deleted.") });

  const sale = open?.sale;

  return (
    <div className="page-shell">
      <section className="panel">
        <div className="panel__header">
          <h2 className="heading-sm sr-only">Flash sales</h2>
          <label className="field flash-filter">
            Status
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              {STATUSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>

        {isError ? (
          <div role="alert">
            <p>We could not load flash sales. <Button onClick={() => refetch()}>Try again</Button></p>
            <p><strong>{describeError(loadError).title}.</strong> {describeError(loadError).cause}</p>
          </div>
        ) : isLoading ? (
          <ul className="flash-grid" aria-busy="true">
            {Array.from({ length: 4 }).map((_, index) => <li key={index} className="flash-card"><span className="skeleton" /><span className="skeleton" /></li>)}
          </ul>
        ) : data.length === 0 ? (
          <p>No flash sales.</p>
        ) : (
          <ul className="flash-grid">
            {data.map((row) => (
              <li key={row.id} className="flash-card">
                <div className="flash-card__head">
                  <h3 className="flash-card__item">{row.itemName}</h3>
                  <span className={`status-pill ${row.status === "live" ? "status-pill--live" : "status-pill--neutral"}`}>{row.status}</span>
                </div>
                <p className="flash-card__meta">{row.businessName}</p>
                <p className="flash-card__meta"><strong>{row.discount}</strong> · {RUNNING.includes(row.status) ? "Ends" : "Ended"} {stamp(row.endsAt)}</p>
                {row.endedReason && REASONS[row.endedReason] ? <p className="flash-card__meta">{REASONS[row.endedReason]}</p> : null}
                <div className="flash-card__actions">
                  {RUNNING.includes(row.status) ? (
                    <>
                      <Button size="sm" disabled={!can("flash.extend")} title={why("flash.extend")} onClick={() => act("extend", row)} aria-label={`Extend sale: ${row.itemName}`}>Extend</Button>
                      <Button size="sm" disabled={!can("flash.end")} title={why("flash.end")} onClick={() => act("end", row)} aria-label={`End sale: ${row.itemName}`}>End sale</Button>
                    </>
                  ) : (
                    <Button size="sm" className="admin-button--danger" disabled={!can("flash.delete")} title={why("flash.delete")} onClick={() => act("delete", row)} aria-label={`Delete sale: ${row.itemName}`}>Delete</Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {open?.kind === "end" && (
        <ConfirmDialog
          title="End flash sale"
          summary={`${sale.itemName} at ${sale.businessName}. Customers see the normal price straight away and the seller is notified.`}
          confirmLabel="End sale"
          danger
          busy={end.isPending}
          error={error}
          onConfirm={(reason) => end.mutate({ id: sale.id, reason })}
          onCancel={close}
        />
      )}
      {open?.kind === "extend" && (
        <ExtendSaleDialog sale={sale} busy={extend.isPending} error={error} onExtend={(endsAt) => extend.mutate({ id: sale.id, endsAt })} onCancel={close} />
      )}
      {open?.kind === "delete" && (
        <ConfirmDialog
          title="Delete flash sale"
          summary={`${sale.itemName} at ${sale.businessName}. The record is removed for you and the seller. This cannot be undone.`}
          confirmLabel="Delete"
          danger
          askReason={false}
          busy={remove.isPending}
          error={error}
          onConfirm={() => remove.mutate({ id: sale.id })}
          onCancel={close}
        />
      )}
    </div>
  );
}
