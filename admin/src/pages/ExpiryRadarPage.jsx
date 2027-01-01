import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/index.js";
import Button from "../components/Button.jsx";
import GraceDialog from "../components/GraceDialog.jsx";
import LoadError from "../components/LoadError.jsx";
import Modal from "../components/Modal.jsx";
import { usePermissions } from "../hooks/usePermissions.js";
import { daysLeftLabel, groupRadar, revenueAtRisk, whatsappLink } from "../lib/moderation.js";
import { businessDayShort, stampDay } from "../lib/time.js";
import { formatKes } from "@epicmkt/shared";
import "../styles/pages/renewals.css";

const WINDOWS = [[7, "7 days"], [14, "14 days"], [30, "30 days"], [60, "60 days"]];

export default function ExpiryRadarPage() {
  const [days, setDays] = useState(30);
  const [only, setOnly] = useState("all");
  const [graceFor, setGraceFor] = useState(null);
  const { data = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-expiry-radar", days],
    queryFn: () => api.getExpiryRadar({ days }),
    refetchInterval: 5 * 60_000,
  });
  const groups = groupRadar(data);
  const waiting = data.filter((row) => row.payment_waiting).length;
  const shown = groups.filter((g) => g.rows.length > 0 && (only === "all" || only === g.id));

  return (
    <div className="page-shell">
      <section className="panel renewals">
        <div className="panel__header">
          <h2 className="heading-sm sr-only">Renewals</h2>
          <label className="field">Look ahead
            <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
              {WINDOWS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>

        {isError ? <LoadError what="the renewals" error={error} onRetry={refetch} /> : isLoading ? <p role="status">Loading…</p> : (
          <>
            <dl className="renewals__stats">
              <div><dt>Listings</dt><dd>{data.length}</dd></div>
              <div><dt>Still to collect, a month</dt><dd>{formatKes(revenueAtRisk(data))}</dd></div>
              <div><dt>Payments to confirm</dt><dd>{waiting}</dd></div>
            </dl>
            <div className="renewals__filters" role="group" aria-label="Show">
              {[{ id: "all", label: "All", rows: data }, ...groups].map((g) => (
                <button key={g.id} type="button" className="renewals__chip" aria-pressed={only === g.id} onClick={() => setOnly(g.id)}>{g.label} <span>{g.rows.length}</span></button>
              ))}
            </div>
            {shown.length === 0 ? <p className="muted">{data.length === 0 ? "Nothing needs renewing in this window." : "No listing in this group."}</p> : null}
            <div className="renewals__groups">
              {shown.map((group) => (
                <section key={group.id} className={`renewals__group renewals__group--${group.id}`} aria-labelledby={`radar-${group.id}`} style={{ flexGrow: group.rows.length }}>
                  <h3 className="heading-flow" id={`radar-${group.id}`}>{group.label} <span className="tabs__count">{group.rows.length}</span></h3>
                  <p className="muted">{group.hint}</p>
                  <ul>
                    {group.rows.map((row) => <Renewal key={row.id} row={row} onGrace={() => setGraceFor(row.id)} />)}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </section>
      {graceFor ? <RowGrace id={graceFor} onClose={() => setGraceFor(null)} /> : null}
    </div>
  );
}

function Renewal({ row, onGrace }) {
  const { can } = usePermissions();
  const link = whatsappLink(row.whatsapp || row.phone, `Hello ${row.name}, your EpicMKT listing needs renewing. Reply here if you need help paying.`);
  return (
    <li className="renewals__card">
      <div className="renewals__top">
        <Link to={`/admin/businesses/${row.id}`}>{row.name}</Link>
        <strong className="renewals__when">{daysLeftLabel(row)}</strong>
      </div>
      <dl className="renewals__facts">
        <div><dt>Plan</dt><dd>{`${row.plan_key} · ${formatKes(row.monthly_price)}`}</dd></div>
        <div><dt>Paid until</dt><dd>{businessDayShort(row.paid_until)}</dd></div>
        <div><dt>Last reminder</dt><dd>{row.last_reminder_at ? stampDay(row.last_reminder_at) : "None sent"}</dd></div>
      </dl>
      {row.payment_waiting ? <p><span className="status-pill status-pill--healthy">Waiting to confirm</span></p> : null}
      <div className="renewals__actions">
        {link ? <a className="admin-button admin-button--sm secondary-button" href={link} target="_blank" rel="noreferrer" aria-label={`Message ${row.name} on WhatsApp`}>WhatsApp</a> : null}
        {can("messages.send") ? <Link className="admin-button admin-button--sm secondary-button" to={`/admin/messages?business=${row.id}`} aria-label={`Message ${row.name} in the app`}>Message</Link> : null}
        {can("businesses.extend") ? <Button size="sm" aria-label={`Change grace for ${row.name}`} onClick={onGrace}>Change grace</Button> : null}
      </div>
    </li>
  );
}

/** The radar row does not carry the grace setting, so it is read from the business before the dialog opens. */
function RowGrace({ id, onClose }) {
  const detail = useQuery({ queryKey: ["admin-business", id], queryFn: () => api.getBusinessDetail(id), retry: false });
  if (detail.data) return <GraceDialog business={detail.data.business} onClose={onClose} />;
  return (
    <Modal title="Grace period" onClose={onClose}>
      {detail.isError ? <LoadError what="this business" error={detail.error} onRetry={() => detail.refetch()} /> : <p role="status" className="muted">Opening…</p>}
    </Modal>
  );
}
