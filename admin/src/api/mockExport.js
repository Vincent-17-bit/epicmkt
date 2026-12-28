import { ApiError } from "./errors.js";
import { listAllBusinesses } from "./mock.js";
import { toCsv } from "../components/DataTable/csv.js";

// Demo stand-in for the admin-export function: businesses only, the same allow-list idea, the same result shape.
const BUSINESS_COLUMNS = ["id", "seller_id", "slug", "name", "category_id", "plan_key", "status", "paid_until", "phone", "created_at"];

export async function exportDataset({ dataset, ids }) {
  if (dataset !== "businesses") throw new ApiError("bad_request");
  const all = await listAllBusinesses({});
  const rows = (ids ? all.filter((r) => ids.includes(r.id)) : all).slice(0, 10_000);
  const columns = BUSINESS_COLUMNS.map((key) => ({ header: key, accessor: (row) => row[key] }));
  return { text: toCsv(columns, rows), rows: rows.length, truncated: false };
}

export async function getBusinessReportDetails({ ids }) {
  return ids.map((id, i) => ({
    id, owner_name: `Owner ${i + 1}`, owner_full_name: `Owner ${i + 1} Demo`, owner_phone: "+254700000000", owner_alt_phone: null,
    owner_email: `owner${i + 1}@example.com`, phone: "+254711000000", whatsapp: "+254711000000", email: `shop${i + 1}@example.com`,
    login_email: `login${i + 1}@example.com`, county: "Nairobi", town: "Westlands", address: "Demo Road", status_reason: null,
    monthly_price: 1500, deleted_at: null, created_at: "2026-10-01T09:00:00+03:00", owner_reg_number: null, owner_website: null,
  }));
}
