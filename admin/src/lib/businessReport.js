// "Download report": which businesses go in, what the file is called and what each column holds.
// `rows` are the Businesses table's rows; `details` are the owner and application fields from admin-export.
import { STATE_META } from "../components/StatusChip.jsx";
import { deriveState, isVisibleToCustomers } from "./status.js";

export const REPORT_GROUPS = [
  { id: "shown", label: "What the table shows now", title: "Businesses on screen", hint: "The tab, search and filters you have set.", match: () => true },
  { id: "all", label: "All (including deleted)", title: "All businesses", match: () => true },
  { id: "active", label: "Active (customers see them)", title: "Active businesses", match: (r) => isVisibleToCustomers(r) },
  ...["live", "expiring", "grace", "expired", "paused", "suspended", "unlisted", "deleted"].map((state) => ({
    id: state,
    label: STATE_META[state].label,
    title: { live: "Live businesses", expiring: "Businesses expiring soon", grace: "Businesses in the grace period", expired: "Expired businesses", paused: "Paused businesses", suspended: "Suspended businesses", unlisted: "Unlisted businesses", deleted: "Deleted businesses" }[state],
    match: (r) => deriveState(r) === state,
  })),
  { id: "strikes", label: "With strikes", title: "Businesses with strikes", match: (r) => r.strikes > 0 },
  { id: "flagged", label: "With open flags", title: "Businesses with open flags", match: (r) => r.openFlags > 0 },
  {
    id: "warning",
    label: "Under warning",
    hint: "A strike or an open flag, and not suspended or deleted.",
    title: "Businesses under warning",
    match: (r) => (r.strikes > 0 || r.openFlags > 0) && !["suspended", "deleted"].includes(deriveState(r)),
  },
  { id: "unpaid", label: "With an unconfirmed payment", title: "Businesses with an unconfirmed payment", match: (r) => Boolean(r.unconfirmedPayment) },
];

export const groupById = (id) => REPORT_GROUPS.find((group) => group.id === id) ?? REPORT_GROUPS[1];

const yesNo = (value) => (value ? "Yes" : "No");
const day = (value) => (value ? String(value).slice(0, 10) : "");
const words = (value) => (value ? value.charAt(0).toUpperCase() + value.slice(1) : "");

// [header, width in characters, value(row, detail), kind]. "date" and "money" become real Excel values.
export const REPORT_COLUMNS = [
  ["Business name", 28, (r) => r.name],
  ["Seller ID", 14, (r) => r.sellerId],
  ["Category", 18, (r) => r.category],
  ["Status", 14, (r) => STATE_META[deriveState(r)]?.label ?? deriveState(r)],
  ["Status reason", 26, (r, d) => d.status_reason],
  ["Plan", 10, (r) => words(r.plan)],
  ["Monthly price (KES)", 12, (r, d) => d.monthly_price, "money"],
  ["Verified", 9, (r) => yesNo(r.verified)],
  ["Featured", 9, (r) => yesNo(r.featured)],
  ["Paid until", 12, (r) => day(r.paidUntil), "date"],
  ["Unconfirmed payment", 12, (r) => yesNo(r.unconfirmedPayment)],
  ["Owner name", 24, (r, d) => d.owner_full_name || d.owner_name || r.ownerName],
  ["Owner email", 30, (r, d) => d.owner_email],
  ["Owner phone", 16, (r, d) => d.owner_phone],
  ["Owner other phone", 16, (r, d) => d.owner_alt_phone],
  ["Store email", 30, (r, d) => d.email],
  ["Login email", 30, (r, d) => d.login_email],
  ["Store phone", 16, (r, d) => d.phone || r.phone],
  ["WhatsApp", 16, (r, d) => d.whatsapp],
  ["Website", 24, (r, d) => d.owner_website],
  ["County", 14, (r, d) => d.county || r.county],
  ["Town", 14, (r, d) => d.town || r.town],
  ["Address", 30, (r, d) => d.address],
  ["Registration number", 18, (r, d) => d.owner_reg_number],
  ["Store address name", 22, (r) => r.slug],
  ["Items", 8, (r) => r.items],
  ["Strikes", 8, (r) => r.strikes],
  ["Open flags", 9, (r) => r.openFlags],
  ["Open reports", 9, (r) => r.openReports],
  ["Agent", 18, (r) => r.agent],
  ["Tags", 20, (r) => (r.tags ?? []).join(", ")],
  ["Joined", 12, (r, d) => day(d.created_at || r.createdAt), "date"],
  ["Last login", 12, (r) => day(r.lastLogin), "date"],
  ["Last edit", 12, (r) => day(r.lastEdit), "date"],
  ["Deleted on", 12, (r, d) => day(d.deleted_at), "date"],
].map(([header, width, value, kind]) => ({ header, width, value, kind }));

// The heading over each group of columns, named at the group's first column.
const SECTION_STARTS = { "Business name": "Business", "Owner name": "Owner", "Store email": "Contacts", County: "Location", Items: "Records" };
let section = "";
for (const column of REPORT_COLUMNS) {
  section = SECTION_STARTS[column.header] ?? section;
  column.section = section;
}

/** The numbered rows of the report, in name order. */
export function reportRows(rows, details) {
  const byId = new Map(details.map((detail) => [detail.id, detail]));
  return [...rows]
    .sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .map((row, index) => [index + 1, ...REPORT_COLUMNS.map((column) => column.value(row, byId.get(row.id) ?? {}) ?? "")]);
}

/** The columns and rows without the columns that are empty for every business, so a spreadsheet opens on real information. */
export function withoutEmptyColumns(columns, rows) {
  const kept = columns.map((_, i) => i).filter((i) => rows.some((row) => row[i + 1] !== "" && row[i + 1] != null));
  return { columns: kept.map((i) => columns[i]), rows: rows.map((row) => [row[0], ...kept.map((i) => row[i + 1])]) };
}

export const reportFileName = (groupId) => `epicmkt-${groupById(groupId).title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
