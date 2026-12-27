import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleCheck, faMinus, faStar } from "@fortawesome/free-solid-svg-icons";
import HealthRing from "../../components/HealthRing.jsx";
import StatusChip, { FlagChip, STATE_META } from "../../components/StatusChip.jsx";
import { compactCountdown, daysLeft, formatBusinessDate, formatDate, formatDateTime } from "../../lib/time.js";
import { deriveState } from "../../lib/status.js";

const yesNo = (value) => (value ? "Yes" : "No");

export const columns = [
  {
    key: "name",
    header: "Business",
    locked: true,
    min: 210,
    grow: 2,
    sortKey: true,
    render: (row) => (
      <div className="biz-name">
        <span className="biz-logo" aria-hidden="true">{row.name[0]}</span>
        <div className="dt__stack">
          <span className="biz-title">
            <Link className="dt__link" title={row.name} to={`/admin/businesses/${row.id}`}><strong>{row.name}</strong></Link>
            {row.verified ? <FontAwesomeIcon icon={faCircleCheck} className="biz-title__mark" title="Verified" aria-label="Verified" /> : null}
            {row.featured ? <FontAwesomeIcon icon={faStar} className="biz-title__mark biz-title__mark--star" title="Featured" aria-label="Featured" /> : null}
          </span>
          <span>{[row.category, row.town].filter(Boolean).join(" · ")}</span>
        </div>
      </div>
    ),
    accessor: (row) => row.name,
  },
  { key: "category", header: "Category", hiddenByDefault: true, accessor: (row) => row.category },
  { key: "town", header: "Town", hiddenByDefault: true, accessor: (row) => row.town },
  {
    key: "owner",
    header: "Owner",
    min: 130,
    render: (row) => (
      <div className="dt__stack">
        <strong>{row.ownerName}</strong>
        <span>{row.phone}</span>
      </div>
    ),
    csv: (row) => `${row.ownerName} ${row.phone}`,
  },
  {
    key: "status",
    header: "Status",
    min: 130,
    render: (row) => <StatusChip state={deriveState(row)} />,
    csv: (row) => STATE_META[deriveState(row)].label,
  },
  { key: "plan", header: "Plan", min: 80, accessor: (row) => row.plan },
  {
    key: "verified", hiddenByDefault: true,
    header: "Verified",
    min: 120,
    render: (row) => (
      <span className="biz-mark">
        <FontAwesomeIcon icon={row.verified ? faCircleCheck : faMinus} />
        {row.verified ? "Verified" : "No"}
      </span>
    ),
    csv: (row) => yesNo(row.verified),
  },
  {
    key: "featured", hiddenByDefault: true,
    header: "Featured",
    min: 120,
    render: (row) => (
      <span className="biz-mark">
        <FontAwesomeIcon icon={row.featured ? faStar : faMinus} />
        {row.featured ? "Featured" : "No"}
      </span>
    ),
    csv: (row) => yesNo(row.featured),
  },
  {
    key: "paidUntil",
    header: "Paid until",
    min: 112,
    sortKey: true,
    render: (row) => (
      <div className="dt__stack">
        <strong>{formatBusinessDate(row.paidUntil)}</strong>
        <span>{compactCountdown(daysLeft(row.paidUntil))}</span>
      </div>
    ),
    csv: (row) => row.paidUntil,
  },
  { key: "items", hiddenByDefault: true, header: "Items", min: 90, align: "end", sortKey: true, accessor: (row) => row.items },
  {
    key: "flags",
    header: "Flags",
    min: 96,
    render: (row) => (row.openFlags ? <FlagChip count={row.openFlags} /> : "None"),
    csv: (row) => row.openFlags,
  },
  {
    key: "health",
    header: "Health",
    min: 150,
    sortKey: "healthScore",
    render: (row) => <HealthRing health={row.health} score={row.healthScore} trend={row.healthTrend} showLabel />,
    accessor: (row) => row.healthScore,
    csv: (row) => (row.healthScore === null || row.healthScore === undefined ? "" : `${row.healthScore} ${row.health?.label ?? ""}`.trim()),
  },
  {
    key: "lastLogin", hiddenByDefault: true,
    header: "Last login",
    min: 150,
    sortKey: true,
    render: (row) => formatDateTime(row.lastLogin),
    csv: (row) => row.lastLogin,
  },
  {
    key: "createdAt",
    header: "Created",
    min: 130,
    sortKey: true,
    hiddenByDefault: true,
    render: (row) => formatDate(row.createdAt),
    csv: (row) => row.createdAt,
  },
  {
    key: "lastEdit",
    header: "Last edit",
    min: 150,
    sortKey: true,
    hiddenByDefault: true,
    render: (row) => formatDateTime(row.lastEdit),
    csv: (row) => row.lastEdit,
  },
  { key: "strikes", header: "Strikes", min: 90, align: "end", sortKey: true, hiddenByDefault: true, accessor: (row) => row.strikes },
  { key: "agent", header: "Agent", min: 150, hiddenByDefault: true, render: (row) => row.agent ?? "Unassigned", csv: (row) => row.agent ?? "" },
  { key: "tags", header: "Tags", min: 150, hiddenByDefault: true, render: (row) => row.tags.join(", ") || "None", csv: (row) => row.tags.join("; ") },
];
