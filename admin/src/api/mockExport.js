import { ApiError } from "./errors.js";
import { listAllBusinesses } from "./mockBusinesses.js";
import { toCsv } from "../components/DataTable/csv.js";
import { zonedDay } from "@epicmkt/shared";

// Demo stand-in for the admin-export function: businesses only, the same allow-list idea, the same result shape.
const BUSINESS_COLUMNS = ["id", "seller_id", "slug", "name", "category_id", "plan_key", "status", "paid_until", "phone", "created_at"];

export async function exportDataset({ dataset, ids, timeZone = "UTC" }) {
  if (dataset !== "businesses") throw new ApiError("bad_request");
  const all = await listAllBusinesses({});
  const rows = (ids ? all.filter((r) => ids.includes(r.id)) : all).slice(0, 10_000);
  const columns = BUSINESS_COLUMNS.map((key) => ({ header: key, accessor: (row) => row[key] }));
  return { text: toCsv(columns, rows), filename: `epicmkt-businesses-${zonedDay(new Date(), timeZone).replace(/-/g, "")}.csv`, rows: rows.length, truncated: false };
}
