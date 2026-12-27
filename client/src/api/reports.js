import { supabase } from "./applications/lazySupabase.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function submitReport({ businessId, itemId = null, reason, message = "", contact = "" } = {}) {
  if (!UUID.test(String(businessId ?? ""))) throw Object.assign(new Error("Business not found"), { name: "NotFoundError" });
  // An item is optional: without one the whole business is reported, as before. With one, the database checks it belongs to the business.
  if (itemId != null && !UUID.test(String(itemId))) throw Object.assign(new Error("Item not found"), { name: "NotFoundError" });
  const args = { p_business: businessId, p_reason: reason, p_message: message, p_contact: contact };
  if (itemId != null) args.p_item = itemId;
  const { data, error } = await supabase.rpc("submit_report", args);
  if (error) throw Object.assign(new Error(error.message || "request_failed"), { name: "ReportError" });
  if (data?.ok) return { ok: true };
  if (data?.error === "invalid") throw Object.assign(new Error("Please fix the highlighted fields"), { name: "ValidationError", fields: data.fields ?? {} });
  throw Object.assign(new Error(data?.error || "request_failed"), { name: data?.error === "not_found" ? "NotFoundError" : "ReportError" });
}
