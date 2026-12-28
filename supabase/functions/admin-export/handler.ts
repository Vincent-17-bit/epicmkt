import { json, readJson, wrap, z } from "../_shared/seller.ts";
import { addDays } from "../_shared/dates.ts";
import { isValidTimeZone, startOfDayUtcIso, tzOffsetMinutes, zonedDay } from "../_shared/synced/time.js";
import { corsHeaders } from "../_shared/http.ts";
import { writeAudit } from "../_shared/audit.ts";
import { isResponse, limitAdmin, requireRole, toCsv, type AdminRole, type OutboundDeps } from "../_shared/outbound.ts";

// CSV (or JSON) export of an admin dataset. Every export is recorded in the audit log.
//
// Columns are an explicit allow-list per dataset: nothing is exported by `select *`, so a column added to a table
// later is not exposed by accident. Message bodies, recipient addresses and applicant ID documents are not exported.

export const MAX_ROWS = 10_000;
const PAGE = 1000; // PostgREST returns at most one page per request

// `timestamps` are exported as ISO 8601 with the offset of the caller's zone. `money` names an amount column
// whose currency code is written next to it: the column name says the currency (`amount_kes` is KES), and the code goes in the
// computed column `currency`. Those computed columns are not in the table, so they are never selected.
type Money = { amount: string; currency: string };
// `related` adds columns from the row another table points at (`key` is the pointer), written as `<prefix>_<column>`.
type Related = { key: string; table: string; prefix: string; columns: string[] };
type Dataset = { table: string; roles: AdminRole[]; dateColumn: string; columns: string[]; timestamps?: string[]; money?: Money[]; related?: Related; idsOnly?: boolean };

/** The zone date ranges and timestamps are drawn in when the caller names none. */
export const DEFAULT_EXPORT_ZONE = "UTC";

export const DATASETS: Record<string, Dataset> = {
  payments: {
    table: "payments", roles: ["owner", "finance"], dateColumn: "created_at",
    timestamps: ["submitted_at", "confirmed_at", "created_at"], money: [{ amount: "amount_kes", currency: "currency" }],
    columns: ["id", "business_id", "amount_kes", "currency", "method", "kind", "status", "mpesa_code", "reference", "receipt_no", "plan_key", "category_id", "period_start", "period_end", "submitted_at", "confirmed_at", "created_at"],
  },
  businesses: {
    table: "businesses", roles: ["owner", "support"], dateColumn: "created_at",
    timestamps: ["paid_until", "created_at"],
    columns: ["id", "seller_id", "slug", "name", "category_id", "plan_key", "status", "verification_level", "featured", "paid_until", "phone", "email", "county", "town", "created_at"],
  },
  // The full owner-and-business record behind the admin's "Download report". Only for the rows asked for, never the whole table.
  // Identity numbers, tax numbers and documents stay out.
  business_report: {
    table: "businesses", roles: ["owner", "support"], dateColumn: "created_at", idsOnly: true,
    timestamps: ["deleted_at"],
    columns: ["id", "owner_name", "phone", "whatsapp", "email", "login_email", "county", "town", "address", "status_reason", "monthly_price", "deleted_at", "created_at"],
    related: { key: "application_id", table: "applications", prefix: "owner", columns: ["owner_full_name", "phone", "alt_phone", "email", "reg_number", "website"] },
  },
  messages: {
    table: "messages", roles: ["owner", "support"], dateColumn: "created_at", timestamps: ["scheduled_at", "sent_at", "created_at"], money: [{ amount: "cost_kes", currency: "cost_currency" }],
    columns: ["id", "business_id", "application_id", "channel", "kind", "template_key", "subject", "status", "attempts", "transactional", "provider_id", "error", "cost_kes", "cost_currency", "scheduled_at", "sent_at", "created_at"],
  },
  audit: {
    table: "audit_log", roles: ["owner"], dateColumn: "created_at", timestamps: ["created_at"],
    columns: ["id", "created_at", "actor_role", "actor_id", "business_id", "action", "entity", "entity_id"],
  },
};

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), "bad_date");

const Body = z.object({
  dataset: z.enum(["payments", "businesses", "business_report", "messages", "audit"]),
  format: z.enum(["csv", "json"]).default("csv"),
  from: day.optional(), // inclusive calendar day in `timeZone`
  to: day.optional(),   // inclusive
  timeZone: z.string().max(64).refine((z) => isValidTimeZone(z), "bad_time_zone").default(DEFAULT_EXPORT_ZONE), // the admin's zone (IANA name)
  ids: z.array(z.string().uuid()).max(MAX_ROWS).optional(), // export only these rows (the admin's filtered view); still the allow-listed columns
}).refine((v) => !v.from || !v.to || v.from <= v.to, "from_after_to");

const inRange = (value: unknown, gte: string | null, lt: string | null) => {
  const t = Date.parse(String(value));
  return (!gte || t >= Date.parse(gte)) && (!lt || t < Date.parse(lt));
};

/** An instant as ISO 8601 with the zone's own offset (hours and minutes after the time; UTC writes zero offset). Anything that is not an instant is returned as is. */
export function isoWithOffset(value: unknown, zone: string): unknown {
  if (value == null || value === "") return value;
  const t = Date.parse(String(value));
  if (!Number.isFinite(t)) return value;
  const minutes = tzOffsetMinutes(t, zone) as number;
  const local = new Date(t + minutes * 60_000).toISOString().slice(0, 19);
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  return `${local}${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(Math.round(abs % 60)).padStart(2, "0")}`;
}

/** The currency code a money column is written in, from its name: amount_kes -> KES. */
export const currencyOf = (column: string): string | null => /_([a-z]{3})$/.exec(column)?.[1]?.toUpperCase() ?? null;

function shapeRow(ds: Dataset, row: Record<string, unknown>, zone: string): Record<string, unknown> {
  const out: Record<string, unknown> = { ...row };
  for (const c of ds.timestamps ?? []) out[c] = isoWithOffset(row[c], zone);
  for (const m of ds.money ?? []) out[m.currency] = row[m.amount] == null ? "" : currencyOf(m.amount);
  return out;
}

export const adminExport = (d: OutboundDeps) => wrap(async (req) => {
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: "bad_request", issues: parsed.error.issues.map((i) => i.message) }, 422);
  const b = parsed.data;
  const ds = DATASETS[b.dataset];

  if (ds.idsOnly && !b.ids) return json({ error: "bad_request", issues: ["ids_required"] }, 422);

  const actor = await requireRole(req, d.db, ds.roles);
  if (isResponse(actor)) return actor;
  const limited = await limitAdmin(d, actor, "export");
  if (limited) return limited;

  const zone = b.timeZone;
  const gte = b.from ? startOfDayUtcIso(b.from, zone) : null;
  // The day AFTER `to` begins, exclusive: right on a 23 or 25 hour day too, unlike adding 24 hours.
  const lt = b.to ? startOfDayUtcIso(addDays(b.to, 1), zone) : null;
  const computed = new Set((ds.money ?? []).map((m) => m.currency));
  const select = [...ds.columns.filter((c) => !computed.has(c)), ...(ds.related ? [ds.related.key] : [])].join(",");

  const rows: Record<string, unknown>[] = [];
  if (b.ids) {
    // The admin's own filtered view: fetch exactly those rows, in small groups (a long id list does not fit in one URL).
    const wanted = [...new Set(b.ids)];
    for (let i = 0; i < wanted.length; i += 100) {
      const { data, error } = await d.db.from(ds.table).select(select).in("id", wanted.slice(i, i + 100));
      if (error) return json({ error: "server_error" }, 500);
      rows.push(...(data ?? []).filter((r: Record<string, unknown>) => inRange(r[ds.dateColumn], gte, lt)));
    }
    rows.sort((x, y) => String(y[ds.dateColumn]).localeCompare(String(x[ds.dateColumn])) || String(x.id).localeCompare(String(y.id)));
  } else {
    for (let start = 0; rows.length <= MAX_ROWS; start += PAGE) {
      let q = d.db.from(ds.table).select(select);
      if (gte) q = q.gte(ds.dateColumn, gte);
      if (lt) q = q.lt(ds.dateColumn, lt);
      const { data, error } = await q.order(ds.dateColumn, { ascending: false }).order("id").range(start, start + PAGE - 1);
      if (error) return json({ error: "server_error" }, 500);
      rows.push(...(data ?? []));
      if ((data ?? []).length < PAGE) break;
    }
  }
  const truncated = rows.length > MAX_ROWS;
  if (truncated) rows.length = MAX_ROWS;
  let columns = ds.columns;
  let full = rows;
  if (ds.related) {
    const { key, table, prefix, columns: extra } = ds.related;
    const name = (c: string) => (c.startsWith(`${prefix}_`) ? c : `${prefix}_${c}`);
    const wanted = [...new Set(rows.map((r) => r[key]).filter(Boolean))] as string[];
    const found = new Map<unknown, Record<string, unknown>>();
    for (let i = 0; i < wanted.length; i += 100) {
      const { data, error } = await d.db.from(table).select(["id", ...extra].join(",")).in("id", wanted.slice(i, i + 100));
      if (error) return json({ error: "server_error" }, 500);
      for (const r of (data ?? []) as Record<string, unknown>[]) found.set(r.id, r);
    }
    full = rows.map((r) => {
      const other = found.get(r[key]);
      return { ...r, ...Object.fromEntries(extra.map((c) => [name(c), other?.[c] ?? null])) };
    });
    // owner_full_name and the business's own owner_name keep their own columns.
    columns = [...ds.columns, ...extra.map(name)];
  }
  // Only the listed columns leave, in CSV and JSON alike.
  const out = full.map((r) => {
    const shaped = shapeRow(ds, r, zone);
    return Object.fromEntries(columns.map((c) => [c, shaped[c] ?? null]));
  });

  await writeAudit(d.db, {
    actor: { id: actor.userId, email: actor.email },
    action: "export.run",
    targetType: b.dataset,
    after: { dataset: b.dataset, format: b.format, from: b.from ?? null, to: b.to ?? null, timeZone: zone, filtered: Boolean(b.ids), rows: rows.length, truncated },
    req,
  });

  if (b.format === "json") return json({ ok: true, dataset: b.dataset, count: rows.length, truncated, rows: out });

  // The date in the file name is the date in the caller's zone, the same zone the range and the timestamps use.
  const stamp = zonedDay(d.now(), zone).replace(/-/g, "");
  return new Response(toCsv(columns, out), {
    status: 200,
    headers: {
      ...corsHeaders(),
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="epicmkt-${b.dataset}-${stamp}.csv"`,
      "Cache-Control": "no-store",
      "X-Export-Rows": String(rows.length),
      "X-Export-Truncated": String(truncated),
      "Access-Control-Expose-Headers": "Content-Disposition, X-Export-Rows, X-Export-Truncated",
    },
  });
});
