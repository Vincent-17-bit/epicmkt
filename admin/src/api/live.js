import { supabase } from "../lib/supabaseClient.js";
import { normalizeCounts } from "../lib/counts.js";
import { describeDiscount } from "../lib/flash.js";
import { DEFAULT_TAB, PAGE_SIZE, searchFilter, tabById, tabSortAscending } from "../lib/applications.js";
import { ACTION_TEXT, ApiError, toApiError } from "./errors.js";
import { PROOF_MAX_BYTES, PROOF_MAX_FILES, PROOF_TYPES } from "@epicmkt/shared";

const client = () => {
  if (!supabase) throw new ApiError("unauthorized", "Supabase is not configured.");
  return supabase;
};

// Every read here runs as the signed-in admin, so row-level security decides what comes back.
const check = ({ data, error, count }) => {
  if (error) throw toApiError(error);
  return { data, count };
};

// ---- Counts: the Command Center, the sidebar badges and the queue tabs all read this ---------------------------

export async function getAdminCounts() {
  const db = client();
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [counts, overdue] = await Promise.all([
    db.rpc("admin_counts"),
    // Not part of admin_counts(): submitted applications nobody has opened for over a day. Under RLS only
    // owner and reviewer can see applications, so the Command Center shows this row to those roles only.
    db.from("applications").select("id", { count: "exact", head: true }).eq("status", "submitted").lt("submitted_at", cutoff),
  ]);
  const { data } = check(counts);
  return normalizeCounts(data, { applicationsOver24h: overdue.error ? null : overdue.count });
}

// ---- Businesses: server-side paging, filters, search and sort (migration 0014_admin_live.sql) -----------------------

const MAX_EXPORT = 5000;

const businessArgs = ({ search = "", sort, extra } = {}, page) => ({
  p_tab: extra?.tab ?? "all",
  p_search: search.trim() || null,
  p_sort: sort?.key ?? "paidUntil",
  p_dir: sort?.dir === "desc" ? "desc" : "asc",
  p_filters: extra?.filters ?? {},
  p_limit: page.limit,
  p_offset: page.offset,
});

export async function listBusinesses({ page = 0, pageSize = 50, ...query } = {}) {
  const { data } = check(await client().rpc("admin_businesses_query", businessArgs(query, { limit: pageSize, offset: page * pageSize })));
  return { rows: data?.rows ?? [], total: data?.total ?? 0 };
}

// "Select all" and CSV export. Capped, so one click cannot pull the whole table through the browser.
export async function listAllBusinesses(query = {}) {
  const { data } = check(await client().rpc("admin_businesses_query", businessArgs(query, { limit: MAX_EXPORT, offset: 0 })));
  return data?.rows ?? [];
}

export async function getBusinessTabCounts({ extra } = {}) {
  const { data } = check(await client().rpc("admin_business_tab_counts", { p_filters: extra?.filters ?? {} }));
  return data ?? {};
}

export async function getBusinessFilterOptions() {
  const { data } = check(await client().rpc("admin_business_filter_options"));
  return { categories: [], counties: [], plans: [], agents: [], ...(data ?? {}) };
}

// ---- Live activity: the Command Center feed --------------------------------------------------------------------

export async function getAdminActivity({ limit = 15 } = {}) {
  const { data } = check(await client().rpc("admin_activity", { p_limit: limit }));
  return data ?? [];
}

// Notification rows ("n:...") are deleted for good. Audit rows ("a:...") are only hidden from this admin's feed:
// the audit log itself is never changed (migration 0059). Returns { deleted, dismissed, skipped }.
export async function deleteAdminActivity({ ids, reason = null } = {}) {
  const { data } = check(await client().rpc("admin_delete_activity", { p_ids: ids, p_reason: reason }));
  return { deleted: 0, dismissed: 0, skipped: 0, ...(data ?? {}) };
}

// ---- Applications --------------------------------------------------------------------------------------------

const LIST_COLUMNS = "id, reference_no, business_name, owner_full_name, phone, town, county, plan_key, price_at_submission, status, verification_level, submitted_at, reviewer_id, country, region";

// Everything a reviewer needs and nothing they do not: no finalize token hash, IP hash or user agent.
const DETAIL_COLUMNS = [
  "id", "reference_no", "status", "verification_level", "completeness_hint", "category_id", "plan_key", "price_at_submission",
  "plan_snapshot", "owner_full_name", "owner_id_type", "owner_id_country", "owner_id_number", "phone", "alt_phone", "email", "business_name",
  "registered", "reg_type", "reg_number", "tax_id", "year_established", "kra_pin", "sbp_number", "sbp_expiry", "short_description",
  "template_values", "country", "region", "county", "town", "address", "lat", "lng", "business_phones", "whatsapp", "website", "socials",
  "admin_note", "rejection_reason", "payment_code", "seller_id", "reviewer_id", "review_started_at", "submitted_at",
  "created_at", "updated_at", "category:categories(name)",
].join(", ");

const toListRow = (r) => ({
  id: r.id,
  reference: r.reference_no,
  businessName: r.business_name,
  ownerName: r.owner_full_name,
  phone: r.phone,
  town: r.town,
  county: r.county,
  country: r.country,
  region: r.region,
  plan: r.plan_key,
  price: r.price_at_submission,
  status: r.status,
  verification: r.verification_level,
  submittedAt: r.submitted_at,
  reviewerId: r.reviewer_id,
});

const toApplication = (r) => ({
  id: r.id,
  reference: r.reference_no,
  status: r.status,
  verificationLevel: r.verification_level,
  categoryId: r.category_id,
  categoryName: r.category?.name ?? null,
  plan: r.plan_key,
  price: r.price_at_submission,
  planSnapshot: r.plan_snapshot ?? {},
  ownerName: r.owner_full_name,
  ownerIdType: r.owner_id_type,
  ownerIdCountry: r.owner_id_country,
  ownerIdNumber: r.owner_id_number,
  phone: r.phone,
  altPhone: r.alt_phone,
  email: r.email,
  businessName: r.business_name,
  registered: r.registered,
  regType: r.reg_type,
  regNumber: r.reg_number,
  taxId: r.tax_id,
  yearEstablished: r.year_established,
  kraPin: r.kra_pin,
  sbpNumber: r.sbp_number,
  sbpExpiry: r.sbp_expiry,
  shortDescription: r.short_description,
  templateValues: r.template_values ?? {},
  county: r.county,
  country: r.country,
  region: r.region,
  town: r.town,
  address: r.address,
  lat: r.lat,
  lng: r.lng,
  businessPhones: r.business_phones ?? [],
  whatsapp: r.whatsapp,
  website: r.website,
  adminNote: r.admin_note,
  rejectionReason: r.rejection_reason,
  paymentCode: r.payment_code,
  sellerId: r.seller_id,
  reviewerId: r.reviewer_id,
  reviewStartedAt: r.review_started_at,
  submittedAt: r.submitted_at,
  createdAt: r.created_at,
});

const toDocument = (r) => ({
  id: r.id,
  slotKey: r.slot_key,
  name: r.original_name,
  mime: r.mime,
  size: r.size_bytes,
  verified: r.verified,
  path: r.storage_path,
  replacementPath: r.replacement_path,
  replacementName: r.replacement_name,
});

const toFlag = (r) => ({
  id: r.id,
  path: r.path,
  message: r.message,
  severity: r.severity,
  status: r.status,
  createdAt: r.created_at,
});

const toEvent = (r) => ({ id: r.id, actor: r.actor, type: r.type, data: r.data ?? {}, createdAt: r.created_at });

export async function listApplications({ tab = DEFAULT_TAB, search = "", page = 0, pageSize = PAGE_SIZE } = {}) {
  const def = tabById(tab);
  let query = client()
    .from("applications")
    .select(LIST_COLUMNS, { count: "exact" })
    .in("status", def.statuses)
    .order("submitted_at", { ascending: tabSortAscending(def.id), nullsFirst: false })
    .order("id") // a stable tiebreak, so a row never appears on two pages
    .range(page * pageSize, page * pageSize + pageSize - 1);

  const filter = searchFilter(search);
  if (filter) query = query.or(filter);

  const { data, count } = check(await query);
  return { rows: (data ?? []).map(toListRow), total: count ?? (data ?? []).length };
}

export async function getApplication(id) {
  const db = client();
  const [app, docs, flags, events] = await Promise.all([
    db.from("applications").select(DETAIL_COLUMNS).eq("id", id).maybeSingle(),
    db.from("application_documents")
      .select("id, slot_key, original_name, mime, size_bytes, verified, storage_path, replacement_path, replacement_name, created_at")
      .eq("application_id", id).order("created_at"),
    db.from("application_flags")
      .select("id, path, message, severity, status, created_at")
      .eq("application_id", id).order("created_at"),
    db.from("application_events")
      .select("id, actor, type, data, created_at")
      .eq("application_id", id).order("created_at", { ascending: false }).limit(100),
  ]);

  const application = check(app).data;
  if (!application) throw new ApiError("not_found");
  return {
    application: toApplication(application),
    documents: (check(docs).data ?? []).map(toDocument),
    flags: (check(flags).data ?? []).map(toFlag),
    events: (check(events).data ?? []).map(toEvent),
  };
}

// Starting a review: submitted -> under_review, assigned to the caller. Safe to call again (other statuses
// are returned as they are). Written by the admin_open_application RPC, which also writes the audit entry.
export async function openApplication(id) {
  const { data } = check(await client().rpc("admin_open_application", { p_id: id }));
  return data;
}

// Calls an edge function as the signed-in admin. A non-2xx answer carries `{ error: "<code>" }`; surface the code.
async function callFunction(name, body) {
  const { data, error } = await client().functions.invoke(name, { body });
  if (!error) return data;

  let code = "server_error";
  let details;
  try {
    details = await error.context.json();
    if (typeof details?.error === "string") code = details.error;
  } catch {
    // The body was not JSON (a network failure, for example): keep server_error.
  }
  const failure = new ApiError(code, details?.error ?? error.message, details);
  failure.cause = error;
  throw failure;
}

// action: approve | request_changes | reject | set_verification | return_to_queue. With preview: true nothing is
// sent or changed, and the rendered messages come back so the reviewer can read them first.
export function decideApplication(payload) {
  return callFunction("admin-decide-application", payload);
}

// Application documents sit in the private `applications` bucket. Opening one is written to the audit trail first
// (the same rule admin-proof-url follows for seller proofs); if that fails, the file is not opened.
export async function getApplicationDocumentUrl({ applicationId, slotKey, path }) {
  const db = client();
  check(await db.rpc("admin_log_document_view", { p_id: applicationId, p_slot: slotKey }));
  const { data, error } = await db.storage.from("applications").createSignedUrl(path, 60);
  if (error || !data?.signedUrl) throw toApiError(error ?? new Error("no signed url"));
  return { url: data.signedUrl, expiresIn: 60 };
}

// ---- Payments ------------------------------------------------------------------------------------------------
// Payments arrive by themselves: Safaricom tells the pay-callback function, which records the M-Pesa code.
// This reads the admin_payment_queue view (received transactions plus payments recorded by hand).

export async function getPayments() {
  const { data } = check(
    await client().from("admin_payment_queue").select("*").order("at", { ascending: false }).limit(300),
  );
  return (data ?? []).map((r) => ({
    key: r.row_key,
    txId: r.tx_id,
    receipt: r.receipt_no,
    reference: r.reference,
    businessName: r.business_name,
    town: r.town,
    account: r.account,
    amount: Number(r.amount_kes),
    expected: r.expected_kes == null ? null : Number(r.expected_kes),
    credit: r.credit_kes == null ? null : Number(r.credit_kes),
    suggestedMonths: r.suggested_months,
    status: r.status,
    mpesaCode: r.mpesa_code,
    phone: r.phone,
    payerName: r.payer_name,
    paybill: r.paybill_number,
    at: r.at,
    applicationId: r.application_id,
    businessId: r.business_id,
    appStatus: r.app_status,
    appPaymentCode: r.app_payment_code,
    candidates: r.candidates ?? [],
    note: r.note,
    matchMethod: r.match_method,
    channel: r.channel ?? null,
  }));
}

// Callbacks Safaricom sent that were saved but could not be turned into a payment (a database hiccup, an odd payload).
// A phone-prompt (STK) callback waits a few seconds while Safaricom is asked to confirm it, so only older ones are shown.
const stkItem = (body, name) => (body?.Body?.stkCallback?.CallbackMetadata?.Item ?? []).find((i) => i?.Name === name)?.Value ?? null;
export async function getUnprocessedCallbacks() {
  const { data } = check(
    await client().from("mpesa_callbacks").select("id, kind, received_at, error, body")
      .eq("processed", false).is("dismissed_at", null).order("received_at", { ascending: false }).limit(20),
  );
  const settled = Date.now() - 2 * 60_000;
  return (data ?? []).filter((r) => r.kind !== "stk" || Date.parse(r.received_at) < settled || r.error).map((r) => (r.kind === "stk" ? {
    id: r.id, at: r.received_at, error: r.error ?? "waiting to be checked with Safaricom", kind: "stk",
    code: stkItem(r.body, "MpesaReceiptNumber"), amount: stkItem(r.body, "Amount"), account: "Phone prompt",
  } : {
    id: r.id, at: r.received_at, error: r.error, kind: r.kind,
    code: r.body?.TransID ?? null, amount: r.body?.TransAmount ?? null, account: r.body?.BillRefNumber ?? null,
  }));
}

// Every "Pay now" (STK Push) prompt: who asked, how much, what Safaricom answered, and what the money did.
export async function getStkRequests() {
  const { data } = check(await client().from("admin_stk_requests").select("*").order("created_at", { ascending: false }).limit(200));
  return (data ?? []).map((r) => ({
    id: r.id, status: r.status, purpose: r.purpose, months: r.months, amount: Number(r.amount_kes), phone: r.phone, account: r.account_ref,
    businessName: r.business_name, reference: r.reference, town: r.town, businessId: r.business_id, applicationId: r.application_id,
    receipt: r.mpesa_receipt, paidAmount: r.paid_amount == null ? null : Number(r.paid_amount), resultCode: r.result_code, resultDesc: r.result_desc,
    message: r.message, verification: r.verification, note: r.note, outcome: r.outcome, by: r.initiated_by,
    at: r.created_at, sentAt: r.sent_at, completedAt: r.completed_at,
  }));
}

export async function searchPayTargets(query) {
  const { data } = check(await client().rpc("admin_mpesa_search_targets", { p_q: query }));
  return data ?? [];
}

const PAYMENT_ERRORS = {
  forbidden: "Your role cannot change payments.",
  already_handled: "Someone already handled this payment. Refresh the page.",
  already_applied: "This payment was already turned into months, so it cannot be ignored here.",
  reason_required: "Write a short reason.",
  application_not_payable: "That application was rejected, so it cannot receive a payment.",
  target_not_found: "That business could not be found.",
  invalid_receipt: "The M-Pesa receipt is 10 letters and numbers, like SK12AB34CD.",
  invalid_amount: "Enter the amount shown on the statement.",
  request_not_found: "That prompt could not be found. Refresh the page.",
};
const run = async (call) => {
  try {
    return check(await call).data;
  } catch (e) {
    throw new Error(PAYMENT_ERRORS[e?.code] ?? PAYMENT_ERRORS[String(e?.message ?? "").match(/[a-z_]+$/)?.[0]] ?? "Could not save that. Try again.");
  }
};
export const assignPayment = ({ txId, type, id }) => run(client().rpc("admin_mpesa_assign", { p_tx: txId, p_type: type, p_id: id }));
export const ignorePayment = ({ txId, reason }) => run(client().rpc("admin_mpesa_ignore", { p_tx: txId, p_reason: reason }));
export const reprocessCallback = (id) => run(client().rpc("admin_mpesa_reprocess", { p_callback: id }));
export const dismissCallback = (id) => run(client().rpc("admin_mpesa_dismiss_callback", { p_callback: id }));
// A disputed or receipt-less prompt checked against the M-Pesa statement: credit it with the statement's receipt and amount, or close it.
export const resolveStkRequest = ({ id, action, receipt = null, amount = null, reason }) =>
  run(client().rpc("admin_stk_resolve", { p_id: id, p_action: action, p_receipt: receipt, p_amount: amount, p_reason: reason }));

// A CSV export built by the admin-export function: role check, column allow-list, 10,000 row cap, audit row. The file comes back as
// text plus the name the function chose (dated in `timeZone`). `ids` limits it to the rows the admin is looking at.
export async function exportDataset({ dataset, ids, from, to, timeZone }) {
  const { data } = await client().auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new ApiError("unauthorized", "Your session ended. Sign in again.");
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-export`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
    body: JSON.stringify({ dataset, format: "csv", ...(ids ? { ids } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}), ...(timeZone ? { timeZone } : {}) }),
  });
  if (!response.ok) {
    let details;
    try { details = await response.json(); } catch { /* not JSON: keep server_error */ }
    throw new ApiError(response.status === 429 ? "rate_limited" : typeof details?.error === "string" ? details.error : "server_error", details?.error, details);
  }
  const disposition = response.headers.get("Content-Disposition") ?? "";
  return {
    text: await response.text(),
    filename: /filename="([^"]+)"/.exec(disposition)?.[1] ?? `epicmkt-${dataset}.csv`,
    rows: Number(response.headers.get("X-Export-Rows") ?? 0),
    truncated: response.headers.get("X-Export-Truncated") === "true",
  };
}

const CONFIRM_ERRORS = {
  duplicate_mpesa_code: "This M-Pesa code is already recorded on another payment.",
  invalid_status: "This application is no longer waiting for payment.",
  forbidden: "Your role cannot confirm payments.",
  not_found: "That application could not be found.",
  rate_limited: "Too many tries. Wait a moment and try again.",
};

// Same function the rest of the admin uses: it creates the seller login and sends it by SMS and e-mail.
// When the amount differs from the price it answers with warnings; that comes back as a normal result with
// `requiresAcknowledgement: true` so the page can ask, then call again with acknowledgeWarnings.
export async function confirmPayment({ applicationId, mpesaCode, amount, acknowledgeWarnings = false }) {
  try {
    return await callFunction("admin-confirm-payment", {
      applicationId, mpesaCode, amount: Math.round(amount), months: 1, action: "confirm", acknowledgeWarnings,
    });
  } catch (e) {
    if (e?.details?.requiresAcknowledgement) return e.details;
    throw new Error(CONFIRM_ERRORS[e?.code] ?? "Could not confirm the payment. Try again.");
  }
}


// ---- Messages to sellers, bulk actions and conversations (migration 0016_conversations.sql) ---------------------

const FILE_BUCKET = "message-files";
const ext = (name) => (String(name).includes(".") ? String(name).split(".").pop().toLowerCase() : "");

// Staff files go to one private bucket under admin/. The database checks the path, type and size again.
export async function uploadMessageFiles(files = []) {
  if (files.length > PROOF_MAX_FILES) throw new ApiError("too_many_files", "You can attach up to 3 files.");
  const out = [];
  for (const f of files) {
    if (!PROOF_TYPES[f.type]?.includes(ext(f.name))) throw new ApiError("type_not_allowed", "Only JPG, PNG, WebP and PDF files can be sent.");
    if (f.size > PROOF_MAX_BYTES || f.size === 0) throw new ApiError("file_too_large", "Each file must be 8 MB or smaller.");
    const safe = f.name.replace(/[^A-Za-z0-9._-]/g, "_").slice(-100);
    const path = `admin/${crypto.randomUUID()}-${safe}`;
    const { error } = await client().storage.from(FILE_BUCKET).upload(path, f, { contentType: f.type });
    if (error) throw new ApiError("file_not_uploaded", "A file did not upload. Attach it again.");
    out.push({ path, name: f.name, mime: f.type, size: f.size });
  }
  return out;
}

// Suspend, unsuspend, strike, unlist, tag, feature, extend, assign, message and export. Every change is audited on the
// server. Everything except message and export comes back with an undoToken that undoBulkBusinessAction accepts for 15 minutes.
export async function bulkBusinessAction({ action, ids, reason, params = {} }) {
  const { files, ...rest } = params;
  const sent = action === "message" && files?.length ? { ...rest, attachments: await uploadMessageFiles(files) } : rest;
  const { data } = check(await client().rpc("admin_bulk_business_action", { p_action: action, p_ids: ids, p_reason: reason, p_params: sent }));
  return data;
}

// Puts back what the action changed, for the person who ran it and only once. A business changed by someone else in the
// meantime is left as it is and counted in `skipped`. The undo is audited too.
export async function undoBulkBusinessAction(undoToken) {
  if (!undoToken) throw new ApiError("nothing_to_undo", ACTION_TEXT.nothing_to_undo);
  const { data } = check(await client().rpc("admin_undo_bulk_business_action", { p_token: undoToken }));
  return { restored: data?.restored ?? 0, skipped: data?.skipped ?? 0 };
}

const toMessage = (m, files) => ({
  id: m.id, businessId: m.business_id, businessName: m.businesses?.name ?? "Business", sellerId: m.businesses?.seller_id ?? "",
  sender: m.sender, kind: m.kind, subject: m.subject ?? "Message", body: m.body, needsReply: !!m.needs_reply,
  threadId: m.thread_id ?? m.id, parentId: m.parent_id ?? null, createdAt: m.created_at,
  readAt: m.read_at ?? null, deliveredAt: m.delivered_at ?? null, adminDeliveredAt: m.admin_delivered_at ?? null, adminReadAt: m.admin_read_at ?? null,
  attachments: files.filter((f) => f.message_id === m.id).map((f) => ({ id: f.id, name: f.original_name, mime: f.mime, size: f.size_bytes, path: f.path })),
});

// One page of conversations (one row per business, newest activity first) from migration 0080. The server applies the tab
// (`filter`: all | unread | waiting | resolved) and the search (name, seller ID, subject or body), and returns the size of
// every tab for that search in `counts`. `unread` per row and `unreadTotal` use the same rule as the sidebar badge
// (admin_unread_messages), so they always agree with it.
export async function listConversations({ page = 0, pageSize = 30, filter = "all", search = "" } = {}) {
  const data = (await detailRpc("admin_conversations_page", { ...pageArgs({ page, pageSize }), p_filter: filter, p_search: search.trim() || null })) ?? {};
  return {
    total: data.total ?? 0,
    unreadTotal: data.unread_total ?? 0,
    counts: { all: 0, unread: 0, waiting: 0, resolved: 0, ...(data.counts ?? {}) },
    rows: (data.rows ?? []).map((r) => ({
      id: r.business_id, name: r.business_name ?? "Business", sellerId: r.seller_id ?? "", lastAt: r.last_at, lastSubject: r.last_subject ?? "Message",
      messageCount: r.message_count ?? 0, unread: r.unread ?? 0, waiting: !!r.waiting, resolved: !!r.resolved,
    })),
  };
}

// Messages are loaded for ONE business (the open conversation), or, with unreadOnly, just the unread seller messages
// across businesses (what the bell lists). There is no "everything, newest 1000" any more.
export async function listMessages({ businessId = null, unreadOnly = false, limit = 1000 } = {}) {
  const db = client();
  const build = (hidden) => {
    let q = db.from("messages").select("*, businesses(name, seller_id)").eq("channel", "in_app").not("business_id", "is", null);
    if (hidden) q = q.is("admin_hidden_at", null);
    if (unreadOnly) q = q.eq("sender", "seller").is("admin_read_at", null);
    q = q.order("created_at", { ascending: false }).limit(limit);
    return businessId ? q.eq("business_id", businessId) : q;
  };
  let fq = db.from("message_attachments").select("*").order("created_at", { ascending: false }).limit(1000);
  if (businessId) fq = fq.eq("business_id", businessId);
  let [messages, files] = await Promise.all([build(true), fq]);
  if (messages.error && /admin_hidden_at/.test(messages.error.message ?? "")) messages = await build(false);
  const f = check(files).data ?? [];
  return (check(messages).data ?? []).map((m) => toMessage(m, f));
}

// Staff answer inside an existing thread (parentId), or start one for one business.
export async function sendMessage({ parentId = null, businessId = null, subject = null, body = "", needsReply = false, files = [] }) {
  const attachments = files.length ? await uploadMessageFiles(files) : [];
  const { data } = check(await client().rpc("admin_send_message", {
    p_business_ids: businessId ? [businessId] : null, p_subject: subject, p_body: body, p_needs_reply: needsReply,
    p_attachments: attachments, p_parent: parentId, p_reason: null,
  }));
  return data;
}

// Opening a seller's messages turns the seller's ticks blue. This device receiving them gives two green ticks.
export async function markMessagesRead({ businessId = null, ids = null } = {}) {
  const { data } = check(await client().rpc("admin_mark_messages_read", { p_business: businessId, p_ids: ids }));
  return data;
}
export async function ackMessagesDelivered() {
  const { data } = check(await client().rpc("message_ack_delivered", { p_ids: null }));
  return data;
}
export async function deleteMessage(id) {
  const { data } = check(await client().rpc("admin_delete_message", { p_id: id }));
  return data;
}
export async function deleteConversation({ businessId, threadId = null }) {
  const { data } = check(await client().rpc("admin_delete_conversation", { p_business: businessId, p_thread: threadId }));
  return data;
}
export async function listResolvedConversations() {
  const { data } = check(await client().from("admin_conversation_state").select("business_id"));
  return (data ?? []).map((r) => r.business_id);
}
export async function setConversationResolved({ businessId, resolved }) {
  const { data } = check(await client().rpc("admin_set_conversation_resolved", { p_business: businessId, p_resolved: !!resolved }));
  return data;
}
export async function getUnreadMessages() {
  const { data } = check(await client().rpc("admin_unread_messages"));
  return data ?? 0;
}
export async function openMessageFile(path) {
  const { data, error } = await client().storage.from(FILE_BUCKET).createSignedUrl(path, 300);
  if (error) throw new ApiError("not_found", "We could not open that file.");
  return data.signedUrl;
}

// Which shops price in USD: Map(businessId -> "USD"). A database without migration 0211 (or any failure) is "no USD shops".
export async function getShopCurrencies() {
  try {
    const { data, error } = await client().from("businesses").select("id").eq("currency", "USD").limit(5000);
    return error || !Array.isArray(data) ? new Map() : new Map(data.map((r) => [r.id, "USD"]));
  } catch {
    return new Map();
  }
}

// ---- Flash sales (migration 0013_flash_sales.sql) ---------------------------------------------------------------

// Admins read every flash sale (policy "admin all flash_sales"). The business and item names come along in the
// same request. "ended" also lists cancelled sales (a scheduled sale an admin stopped before it started).
export async function listFlashSales({ status = "" } = {}) {
  let query = client()
    .from("flash_sales")
    .select("id, business_id, starts_at, ends_at, status, ended_reason, discount_type, discount_value, business:businesses(name), item:items(name)")
    .order("ends_at", { ascending: false })
    .limit(200);
  if (status === "ended") query = query.in("status", ["ended", "cancelled"]);
  else if (status) query = query.eq("status", status);

  const { data } = check(await query);
  const usd = await getShopCurrencies();
  return (data ?? []).map((row) => ({
    id: row.id,
    businessName: row.business?.name ?? "Unknown business",
    itemName: row.item?.name ?? "Removed item",
    discount: describeDiscount(row.discount_type, row.discount_value, usd.get(row.business_id) ?? "KES"),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    status: row.status,
    endedReason: row.ended_reason,
  }));
}

const FLASH_END_TEXT = {
  reason_required: "Give a reason of at least 3 characters.",
  not_found: "This flash sale no longer exists.",
  flash_closed: "This flash sale has already ended.",
  forbidden: "Your role is not allowed to end flash sales.",
};

// admin_end_flash_sale ends or cancels the sale, puts customers back on the normal price, tells the seller and
// writes the audit entry, all in one transaction.
export async function endFlashSale({ id, reason }) {
  const { error } = await client().rpc("admin_end_flash_sale", { p_id: id, p_reason: String(reason ?? "").trim() });
  if (error) {
    const known = FLASH_END_TEXT[String(error.message ?? "").trim()] ?? (error.code === "42501" ? FLASH_END_TEXT.forbidden : null);
    if (known) throw new ApiError("flash_end_failed", known);
    throw toApiError(error);
  }
  return { ok: true };
}

// ---- Header search (admin_search, migration 0008_admin.sql) ------------------------------------------------------

// Searches businesses, items, applications, payments and FAQs in one call. Under 2 characters returns nothing.
export async function globalSearch(query) {
  const term = String(query ?? "").trim();
  if (term.length < 2) return {};
  const { data } = check(await client().rpc("admin_search", { q: term, scopes: null, lim: 6 }));
  return data ?? {};
}

// ---- Notifications: what sellers and applicants did, from admin_notifications (migration 0004_core.sql) ----------

export async function getNotifications({ limit = 20, unreadOnly = false } = {}) {
  let query = client()
    .from("admin_notifications")
    .select("id, kind, data, read_at, created_at, business_id, business:businesses(name)")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (unreadOnly) query = query.is("read_at", null);
  const { data } = check(await query);
  return (data ?? []).map((row) => ({
    id: row.id,
    at: row.created_at,
    kind: row.kind,
    business_id: row.business_id ?? null,
    business_name: row.business?.name ?? row.data?.business_name ?? null,
    data: row.data ?? {},
    read: Boolean(row.read_at),
  }));
}

export async function getUnreadNotificationCount() {
  const { count } = check(
    await client().from("admin_notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  );
  return count ?? 0;
}

// ids = a list to mark, or omitted to mark everything unread.
export async function markNotificationsRead(ids) {
  let query = client().from("admin_notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  if (Array.isArray(ids)) query = query.in("id", ids);
  check(await query);
  return { ok: true };
}

// ---- Business detail page (migration 0023_admin_business_detail.sql) -------------------------------------------

const detailRpc = async (fn, args) => check(await client().rpc(fn, args)).data;

export const getBusinessDetail = (id) => detailRpc("admin_business_detail", { p_id: id });
// Every phone number, WhatsApp number and sign-in email this business has had before, newest change first (migration 0158).
// -> [{ id, field: "phone" | "whatsapp" | "login_email", old, new, at, byAdmin, by }]
export const getContactHistory = (businessId) => detailRpc("admin_contact_history", { p_business: businessId });
// Owner only. The removal is written to the audit log with what was removed.
export const deleteContactHistory = (id) => detailRpc("admin_delete_contact_history", { p_id: id });
// The live breakdown plus 30 days of daily snapshots (migration 0078_business_health.sql).
export const getBusinessHealth = (id) => detailRpc("admin_business_health", { p_business: id });
export async function getLoginDelivery(businessId) {
  const { data } = check(
    await client().from("messages").select("channel,status,error,created_at").eq("business_id", businessId)
      .eq("template_key", "login_details").in("channel", ["sms", "email"]).order("created_at", { ascending: false }).limit(10),
  );
  return data ?? [];
}
// A one-time sign-in token for this business's own seller login: { businessName, sellerId, tokenHash }. The seller site exchanges it for a session.
export const openSellerSite = ({ businessId, reason }) => callFunction("admin-open-seller", { businessId, reason });
export const resendLogin = ({ businessId, reason }) => callFunction("admin-reset-seller-password", { businessId, reason });
export const getBusinessPayments = (id) => detailRpc("admin_business_payments", { p_id: id });
export const getBusinessActivity = (id) => detailRpc("admin_business_activity", { p_id: id, p_limit: 50 });
export const getBusinessItems = (id) => detailRpc("admin_business_items", { p_id: id });
export const getBusinessFlags = (id) => detailRpc("admin_business_flags", { p_id: id });
export const getBusinessNotes = (id) => detailRpc("admin_business_notes", { p_id: id });

export const setItemHidden = ({ id, hidden, reason = null }) =>
  detailRpc("admin_set_item_hidden", { p_id: id, p_hidden: hidden, p_reason: reason });
export const setFlagStatus = ({ id, status, note = null }) =>
  detailRpc("admin_set_flag_status", { p_id: id, p_status: status, p_note: note });
// Hide a live business from customers (it becomes "paused"), or show it again.
export const setBusinessVisibility = ({ id, visible, reason = null }) =>
  detailRpc("admin_set_business_visibility", { p_id: id, p_visible: visible, p_reason: reason });

export const addBusinessNote = ({ id, body, pinned = false }) =>
  detailRpc("admin_add_business_note", { p_id: id, p_body: body, p_pinned: pinned });
export const setBusinessNotePinned = ({ noteId, pinned }) =>
  detailRpc("admin_set_business_note_pinned", { p_note_id: noteId, p_pinned: pinned });
export const deleteBusinessNote = (noteId) => detailRpc("admin_delete_business_note", { p_note_id: noteId });

// ---- Moderation, catalogue, approvals and the Expiry Radar (migration 0024_admin_moderation_approvals.sql) ------

const pageArgs = ({ page = 0, pageSize = 50 } = {}) => ({ p_limit: pageSize, p_offset: page * pageSize });

export const getModerationCounts = () => detailRpc("admin_moderation_counts", {});
export const listFlags = ({ status = "open", search = "", ...paging } = {}) =>
  detailRpc("admin_flags_query", { p_status: status, p_search: search.trim() || null, ...pageArgs(paging) });
// A fresh 60 second signed URL for one proof file a seller attached to a flag (admin-proof-url; every opening is audited).
// Never cache the answer: ask again on every click. Errors: not_found, forbidden, rate_limited, server_error.
export const getFlagProofUrl = ({ attachmentId }) => callFunction("admin-proof-url", { attachmentId });
export const listReports = ({ status = "open", search = "", ...paging } = {}) =>
  detailRpc("admin_reports_query", { p_status: status, p_search: search.trim() || null, ...pageArgs(paging) });
export const setReportStatus = ({ id, status, note = null }) => detailRpc("admin_set_report_status", { p_id: id, p_status: status, p_note: note });
export const raiseFlag = ({ businessId, itemId = null, reason, message, dueDays = 3 }) =>
  detailRpc("admin_raise_flag", { p_business: businessId, p_item: itemId, p_reason: reason, p_message: message, p_due_days: dueDays });

export const listCatalog = ({ search = "", state = "all", category = "", ...paging } = {}) =>
  detailRpc("admin_catalog_query", { p_search: search.trim() || null, p_state: state, p_category: category || null, ...pageArgs(paging) });
export const clearItemWorksWith = ({ id, reason }) =>
  detailRpc("admin_clear_item_works_with", { p_item: id, p_reason: reason });
export const bulkSetItemsHidden = ({ ids, hidden, reason = null }) =>
  detailRpc("admin_bulk_set_items_hidden", { p_ids: ids, p_hidden: hidden, p_reason: reason });

export const listChangeRequests = ({ status = "pending", ...paging } = {}) =>
  detailRpc("admin_change_requests_query", { p_status: status, ...pageArgs(paging) });
export const decideChangeRequest = ({ id, approve, note = null }) =>
  detailRpc("admin_decide_change_request", { p_id: id, p_approve: approve, p_note: note });

export const getExpiryRadar = ({ days = 30 } = {}) => detailRpc("admin_expiry_radar", { p_days: days });
export const setModerationFlag = setFlagStatus;

// ---- Broadcasts, message log, templates and Automation (migration 0025_admin_messaging_console.sql) -------------

export const listMessageLog = ({ channel = "all", status = "all", search = "", ...paging } = {}) =>
  detailRpc("admin_message_log_query", { p_channel: channel, p_status: status, p_search: search.trim() || null, ...pageArgs(paging) });
export const getMessageSummary = ({ days = 7 } = {}) => detailRpc("admin_message_summary", { p_days: days });
export const getMessageDetail = (id) => detailRpc("admin_message_detail", { p_id: id });
export const listPendingBroadcasts = () => detailRpc("admin_pending_broadcasts", {});
export const cancelBroadcast = ({ batchId, reason = null }) => detailRpc("admin_cancel_broadcast", { p_batch: batchId, p_reason: reason });
export const rescheduleBroadcast = ({ batchId, scheduledAt }) => detailRpc("admin_reschedule_broadcast", { p_batch: batchId, p_when: scheduledAt });
export const setTemplateEnabled = ({ key, enabled }) => detailRpc("admin_set_template_enabled", { p_key: key, p_enabled: enabled });
export const deleteTemplate = (key) => detailRpc("admin_delete_template", { p_key: key });
// Which mode the edge functions really run in: "live" sends SMS and email, "mock" sends nothing (rows become "simulated").
export const getMessagingMode = () => callFunction("admin-messaging-mode", {});
export const retryMessage = (id) => detailRpc("admin_retry_message", { p_id: id });
export const retryFailedMessages = ({ days = 7 } = {}) => detailRpc("admin_retry_failed_messages", { p_days: days });
export const listTemplates = () => detailRpc("admin_templates_list", {});
export const saveTemplate = ({ key, channel, subject = null, bodyEn, bodySw = null, transactional = false }) =>
  detailRpc("admin_save_template", { p_key: key, p_channel: channel, p_subject: subject, p_body_en: bodyEn, p_body_sw: bodySw, p_transactional: transactional });
// `payload` comes from buildBroadcast() in lib/messaging.js; with payload.preview the function only counts and renders samples.
export const sendBroadcast = (payload) => callFunction("admin-message", payload);

export const getAutomationStatus = () => detailRpc("admin_automation_status", {});
export const setJobActive = ({ name, active }) => detailRpc("admin_set_job_active", { p_name: name, p_active: active });
export const runJob = (name) => detailRpc("admin_run_job", { p_name: name });

// ---- Plans, categories and the template builder (migrations 0026_admin_plans.sql, 0027_admin_categories.sql) ------

export const listPlans = () => detailRpc("admin_plans_list", {});
export const getPlanHistory = ({ category, plan }) => detailRpc("admin_plan_history", { p_category: category, p_plan: plan });
export const savePlan = ({ category, plan, price, benefits, badge = null, reason = null }) =>
  detailRpc("admin_save_plan", { p_category: category, p_plan: plan, p_price: price, p_benefits: benefits, p_badge: badge || null, p_reason: reason });

// Plan limits and feature switches (migration 0111_plan_limits_switches.sql)
export const getPlanLimits = () => detailRpc("admin_plan_limits", {});
export const savePlanLimits = ({ plan, limits, reason = null }) => detailRpc("admin_save_plan_limits", { p_plan: plan, p_limits: limits, p_reason: reason });

export const listCategories = () => detailRpc("admin_categories_list", {});
export const saveCategory = ({ id, name, group, icon = "store", tier, sort = 0, active, template, extraDocs, reason = null }) =>
  detailRpc("admin_save_category", {
    p_id: id, p_name: name, p_grp: group, p_icon: icon, p_tier: tier, p_sort: sort, p_active: active, p_template: template, p_extra_docs: extraDocs, p_reason: reason,
  });

// ---- Audit viewer and Analytics (migration 0028_admin_audit_analytics.sql) ---------------------------------------

export const listAudit = ({ search = "", action = "", actor = "", from = null, to = null, ...paging } = {}) =>
  detailRpc("admin_audit_query", { p_search: search.trim() || null, p_action: action || null, p_actor: actor.trim() || null, p_from: from || null, p_to: to || null, ...pageArgs(paging) });
export const getAuditGroups = () => detailRpc("admin_audit_groups", {});
// Kept for callers of the old stub: the latest entries, newest first.
export const listAuditEntries = async ({ limit = 50 } = {}) => (await listAudit({ pageSize: limit })).rows;
export const getAnalytics = ({ days = 30 } = {}) => detailRpc("admin_analytics", { p_days: days });

// ---- Settings and grace (migration 0029_grace_and_settings.sql) -----------------------------------------------------

export const getSettings = async () => check(await client().rpc("admin_get_settings")).data;

export const saveSettings = async (settings, reason = null) =>
  check(await client().rpc("admin_save_settings", { p_settings: settings, p_reason: reason })).data;

// Photo hover zoom for the whole site. site_settings 'zoom', migration 0140_zoom_settings.sql.
export const getZoomSettings = async () => check(await client().rpc("zoom_settings")).data;
export const saveZoomSettings = async (settings, reason = null) =>
  check(await client().rpc("admin_save_zoom_settings", { p_settings: settings, p_reason: reason })).data;

// Business health weights and thresholds (owner only). site_settings 'health_config', migration 0078_business_health.sql.
export const getHealthConfig = async () => check(await client().rpc("admin_get_health_config")).data;
export const saveHealthConfig = async (config, reason = null) =>
  check(await client().rpc("admin_save_health_config", { p_config: config, p_reason: reason })).data;

export const setBusinessGrace = ({ id, days, reason }) =>
  detailRpc("admin_set_business_grace", { p_business: id, p_days: days, p_reason: reason });

// ---- Open values dictionary review (A18, migration 0090_option_values.sql) ----
// -> { total, values: [{ id, kind, label, key, status, hex, tags, uses, mergedInto, createdAt, reviewedAt }] }
export const listOptionValues = ({ status = null, kind = null, query = "", limit = 50, offset = 0 } = {}) =>
  detailRpc("admin_option_values", { p_status: status, p_kind: kind, p_query: query, p_limit: limit, p_offset: offset });
export const approveOptionValue = (id, fields = null) => detailRpc("admin_approve_option_value", { p_id: id, p_fields: fields });
export const updateOptionValue = (id, fields) => detailRpc("admin_update_option_value", { p_id: id, p_fields: fields });
// Rename and merge answer with the value plus `itemsUpdated` (how many items now show the new spelling).
export const renameOptionValue = (id, label) => detailRpc("admin_rename_option_value", { p_id: id, p_label: label });
export const mergeOptionValue = (from, into) => detailRpc("admin_merge_option_value", { p_from: from, p_into: into });
// Category kit import (migration 0112): adds an approved value, or finds the one there. -> { created, value }
export const importOptionValue = (kind, label, fields = null) => detailRpc("admin_import_option_value", { p_kind: kind, p_label: label, p_fields: fields });

// What shoppers asked for and did not find (migration 0115), across the platform. period is 7 or 30; category is optional.
// -> { period, total, rows: [{ categoryId, productTypeId, filters, count, shops: [{ id, slug, name, count }] }] }
export const getUnmetDemand = (period = 7, category = null) => detailRpc("admin_unmet_demand", { p_period: period, p_category: category });

// Trending (migration 0146): one ranking of what shoppers search for (stores, products, flash sales, categories together), popular this week
// and rising now, rebuilt every hour. The overview is { status: { ok, computedAt, ageMinutes, staleAfterHours, minPeople }, popular, rising,
// counties, hidden, synonyms }. The order is the system's alone (migration 0153 removed pinning). Hiding takes the word out at once.
export const getTrendingOverview = () => detailRpc("admin_trending_overview");
export const hideTrending = (term) => detailRpc("admin_trending_hide", { p_term: term });
export const unhideTrending = (term) => detailRpc("admin_trending_unhide", { p_term: term });
export const setSynonym = (variant, canonical) => detailRpc("admin_synonym_set", { p_variant: variant, p_canonical: canonical });
export const removeSynonym = (variant) => detailRpc("admin_synonym_remove", { p_variant: variant });

// Departments (migration 0118) and what sellers asked for when no product type fit (migration 0091).
// listDepartments -> [{ id, name, sort, active, types, items }]; saveDepartment(id, { name?, sort?, active? }) -> id
export const listDepartments = () => detailRpc("admin_departments_list");

// Official stores (migration 0222). listOfficialStores -> [{ businessId, name, town, all, brands, note, since }]
// setOfficialStore(businessId, { all, brands, note }): all = official for every product, otherwise only for the brands listed.
export const listOfficialStores = () => detailRpc("admin_official_stores_list");
export const setOfficialStore = async (businessId, { all = false, brands = [], note = null } = {}) => {
  await detailRpc("admin_set_official_store", { p_business: businessId, p_all: Boolean(all), p_brands: brands, p_note: note });
};
export const removeOfficialStore = async (businessId) => {
  await detailRpc("admin_remove_official_store", { p_business: businessId });
};
export const saveDepartment = (id, fields) => detailRpc("admin_save_department", { p_id: id, p_fields: fields });
// status: pending | resolved | declined | all -> [{ id, name, note, status, created_at, businessId, businessName, categoryId, alsoAskedBy, adminNote, resolvedTypeId }]
export const listTypeRequests = (status = "pending") => detailRpc("admin_type_requests_list", { p_status: status });
export const listRequestTypes = listProductTypes;
// outcome: "resolved" (with the type that now covers it) or "declined" (with a note the seller sees)
export const resolveTypeRequest = (id, outcome, typeId = null, note = null) => detailRpc("admin_resolve_type_request", { p_id: id, p_outcome: outcome, p_type_id: typeId, p_note: note });
// Items the backfill could not give a type (migration 0190). status: pending | resolved | dismissed | all
// -> [{ itemId, itemName, reason: no_match | several_match | needs_details, candidates: [typeId], status, created_at, typeId, businessId, businessName, categoryId }]
export const listItemTypeReview = (status = "pending") => detailRpc("admin_item_type_review_list", { p_status: status });
// Sets the type (the item stays live). Refused with publish_blocked when the type has required details the item does not have yet.
export const resolveItemTypeReview = (itemId, typeId) => detailRpc("admin_resolve_item_type_review", { p_item_id: itemId, p_type_id: typeId });
export const dismissItemTypeReview = (itemId, note = null) => detailRpc("admin_dismiss_item_type_review", { p_item_id: itemId, p_note: note });

// ---- Size charts and the shoe conversion table (Sizes 1.9, migration 0093_size_chart_types_shoe_conversion.sql) ----
// listSizeCharts -> [{ id, name, category, unit, columns, rows, active, updated_at, product_type_ids, items_using }]
export const listSizeCharts = () => detailRpc("admin_size_charts_list");
// fields: { name, category, unit, columns, rows, active, product_type_ids? } (an absent product_type_ids changes nothing; [] releases every type). -> the chart id
export const saveSizeChart = (id, fields) => detailRpc("admin_save_size_chart", { p_id: id, p_fields: fields });
export const deleteSizeChart = (id) => detailRpc("admin_delete_size_chart", { p_id: id });
// The types a chart can be assigned to. product_types is readable by everyone (policy "product types are public"). -> [{ id, name, sizeChartId }]
export async function listProductTypes() {
  const { data } = check(await client().from("product_types").select("id,name,size_chart_id").eq("active", true).order("name"));
  return (data ?? []).map((t) => ({ id: t.id, name: t.name ?? t.id, sizeChartId: t.size_chart_id ?? null }));
}
// -> { chart: { adult: [...], kids: [...] }, version } ; the built-in table's version is 0 when nothing was saved yet.
export async function getShoeConversion() {
  const { data } = check(await client().from("public_shoe_conversion").select("chart,version").maybeSingle());
  return data ? { chart: data.chart, version: data.version } : null;
}
export const saveShoeConversion = (chart) => detailRpc("admin_save_shoe_conversion", { p_chart: chart });

// Per-item chart (migration 0100). listItemsForSizeChart(chartId, query, limit): items on a chart, or items matching a name search when chartId is null
// -> [{ id, name, product_type_id, size_chart_id, size_chart_name, business_name }]. setItemSizeChart(itemId, chartId|null): owner only.
export const listItemsForSizeChart = (chartId = null, query = "", limit = 30) => detailRpc("admin_items_for_size_chart", { p_chart: chartId, p_query: query || null, p_limit: limit });
export const setItemSizeChart = (itemId, chartId = null) => detailRpc("admin_set_item_size_chart", { p_item: itemId, p_chart: chartId });

// Spec rules per product type (migration 0102). listSpecTypes -> [{ id, name, specRows }]; saveSpecRows(id, rows) is owner only and returns the saved rows.
// this only edits a type's specRows; the rest of a type is edited in the types page.
export const listSpecTypes = () => detailRpc("admin_spec_rows_list");
export const saveSpecRows = (id, rows) => detailRpc("admin_save_spec_rows", { p_id: id, p_rows: rows });

// Product types page (migration 0108). listTypeSettings -> { types, departments, categories }; saveTypeSettings(id, { name, departmentId, categoryIds, axes, active }) is owner only and creates the type when the id is new.
export const listTypeSettings = () => detailRpc("admin_product_types_list");
export const saveTypeSettings = (id, type) => detailRpc("admin_save_product_type", { p_id: id, p_type: type });
// Versions (migration 0126): a draft does not change live items; publishing makes it the live type with the next number.
export const saveTypeDraft = (id, type) => detailRpc("admin_save_type_draft", { p_id: id, p_type: type });
export const discardTypeDraft = (id) => detailRpc("admin_discard_type_draft", { p_id: id });
export const publishTypeVersion = (id, note = null) => detailRpc("admin_publish_type_version", { p_id: id, p_note: note || null });

// Relations page (migration 0109). listRelations -> { relations: [{ id, fromKind, fromId, fromName, toKind, toId, toName, weight, active }], types, departments }.
// saveRelation({ fromKind, fromId, toKind, toId, weight 0-10, active }) and deleteRelation(id) are owner only and audited.
export const listRelations = () => detailRpc("admin_product_relations_list");
export const saveRelation = (r) => detailRpc("admin_save_product_relation", { p_from_kind: r.fromKind, p_from_id: r.fromId, p_to_kind: r.toKind, p_to_id: r.toId, p_weight: r.weight ?? 0, p_active: r.active ?? true });
export const deleteRelation = (id) => detailRpc("admin_delete_product_relation", { p_id: id });

// ---- Content: legal documents, site FAQs, support contacts (migration 0170). Owner only; every write needs a reason of 5+ characters. ----
export const getContentConfig = () => detailRpc("admin_content_config", {});
export const listLegalVersions = ({ key = null } = {}) => detailRpc("admin_legal_list", { p_key: key });
export const getLegalVersion = (id) => detailRpc("admin_legal_get", { p_id: id });
// Saves a NEW version; nothing published is overwritten. Returns { id, version }.
export const saveLegalVersion = ({ key, locale, region = "", title, body, keyPoints = [], reason }) =>
  detailRpc("admin_legal_save", { p_key: key, p_locale: locale, p_region: region, p_title: title, p_body: body, p_key_points: keyPoints, p_reason: reason });
export const listSiteFaqs = ({ locale = null, region = null } = {}) => detailRpc("admin_faqs_list", { p_locale: locale, p_region: region });
export const saveSiteFaq = ({ id = null, locale, region = "", groupKey, groupTitle, question, answer, linkTo = null, linkLabel = null, published = true, reason }) =>
  detailRpc("admin_faq_save", { p_id: id, p_locale: locale, p_region: region, p_group_key: groupKey, p_group_title: groupTitle, p_question: question, p_answer: answer, p_link_to: linkTo, p_link_label: linkLabel, p_published: published, p_reason: reason });
export const reorderSiteFaqs = ({ ids, reason }) => detailRpc("admin_faq_reorder", { p_ids: ids, p_reason: reason });
export const deleteSiteFaq = ({ id, reason }) => detailRpc("admin_faq_delete", { p_id: id, p_reason: reason });
export const getSupportConfig = () => detailRpc("admin_support_get", {});
export const saveSupportConfig = ({ value, reason }) => detailRpc("admin_support_save", { p_value: value, p_reason: reason });

// Seasons (Christmas, Black Friday, Easter, Ramadhan): migration 0182_seasons.sql. Owner only.
export const getSeasons = async () => check(await client().rpc("admin_seasons")).data;
export const saveSeason = async (s, reason) =>
  check(await client().rpc("admin_season_save", { p_id: s.id, p_name: s.name, p_headline: s.headline, p_subline: s.subline, p_starts_on: s.startsOn, p_ends_on: s.endsOn, p_enabled: s.enabled, p_reason: reason })).data;
export const seasonsDefault = async (reason) => check(await client().rpc("admin_season_default", { p_reason: reason })).data;
