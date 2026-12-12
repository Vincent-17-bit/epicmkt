import { applicationSchema } from "./validate.ts";

export const SESSION_MINUTES = 30;
export const OTP_MINUTES = 10;
export const REMEMBER_DAYS = 30;
export const REMEMBER_MINUTES = REMEMBER_DAYS * 24 * 60;

export const FIELD_COLUMNS: Record<string, string> = {
  "owner.fullName": "owner_full_name",
  "owner.idNumber": "owner_id_number",
  "owner.idCountry": "owner_id_country",
  phone: "phone",
  altPhone: "alt_phone",
  email: "email",
  "business.name": "business_name",
  "business.regNumber": "reg_number",
  "business.taxId": "tax_id",
  "business.yearEstablished": "year_established",
  "business.shortDescription": "short_description",
  "location.country": "country",
  "location.region": "region",
  "location.town": "town",
  "location.address": "address",
  "location.lat": "lat",
  "location.lng": "lng",
  "contacts.businessPhones": "business_phones",
  "contacts.whatsapp": "whatsapp",
  "contacts.website": "website",
};

// Fields the Kenya-only form collected. New applications do not have them, but an older application may carry a flag on one,
// so they stay correctable (and only for rows that hold a value for them).
export const LEGACY_COLUMNS: Record<string, string> = {
  "business.regType": "reg_type",
  "business.kraPin": "kra_pin",
  "business.sbpNumber": "sbp_number",
  "business.sbpExpiry": "sbp_expiry",
  "location.county": "county",
};
const LEGACY_CHECKS: Record<string, (v: unknown) => string> = {
  "business.sbpExpiry": (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? "" : "Choose the expiry date on the permit"),
  "business.regType": (v) => (["sole_proprietor", "partnership", "limited_company"].includes(String(v)) ? "" : "Choose a registration type"),
};
const legacyIssue = (path: string, v: unknown) =>
  LEGACY_CHECKS[path]?.(v) || (typeof v === "string" && v.trim().length >= 2 && v.length <= 60 ? "" : "Please check this");

export const isTemplatePath = (p: string) => /^templateValues\.[A-Za-z0-9_-]{1,60}$/.test(p);
export const isDocPath = (p: string) => /^documents\.[a-z0-9_]{2,60}$/.test(p);
export const isEditablePath = (p: string) => p in FIELD_COLUMNS || p in LEGACY_COLUMNS || isTemplatePath(p);

export const nowPlus = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

export async function sessionApp(db: any, sha256Hex: (s: string) => Promise<string>, token: unknown) {
  if (typeof token !== "string" || token.length < 32) return null;
  const { data: s } = await db
    .from("status_sessions")
    .select("application_id, expires_at, remembered, token_hash")
    .eq("token_hash", await sha256Hex(token))
    .maybeSingle();
  if (!s || new Date(s.expires_at).getTime() <= Date.now()) return null;
  if (s.remembered && new Date(s.expires_at).getTime() < Date.now() + (REMEMBER_MINUTES - 60 * 24) * 60_000) {
    await db.from("status_sessions").update({ expires_at: nowPlus(REMEMBER_MINUTES) }).eq("token_hash", s.token_hash);
  }
  const { data: app } = await db.from("applications").select("*").eq("id", s.application_id).maybeSingle();
  return app && app.status !== "uploading" ? app : null;
}

export function rowToPayload(a: any) {
  return {
    categoryId: a.category_id,
    planKey: a.plan_key,
    owner: { fullName: a.owner_full_name, idType: a.owner_id_type, idCountry: a.owner_id_country ?? (["national_id", "maisha_card"].includes(a.owner_id_type) ? "KE" : undefined), idNumber: a.owner_id_number },
    phone: a.phone,
    altPhone: a.alt_phone ?? undefined,
    email: a.email,
    business: {
      name: a.business_name,
      regNumber: a.reg_number ?? undefined,
      taxId: a.tax_id ?? a.kra_pin ?? undefined,
      yearEstablished: a.year_established ?? undefined,
      shortDescription: a.short_description ?? undefined,
    },
    location: { country: a.country ?? "KE", region: a.region ?? a.county ?? undefined, town: a.town, address: a.address, lat: a.lat, lng: a.lng },
    contacts: {
      businessPhones: a.business_phones,
      whatsapp: a.whatsapp,
      website: a.website ?? undefined,
      socials: a.socials ?? {},
    },
    templateValues: a.template_values ?? {},
    conditionalDocs: a.conditional_docs ?? {},
    termsVersion: a.terms_version,
    privacyVersion: a.privacy_version,
    agreeTerms: true,
    agreePrivacy: true,
    authorised: true,
  };
}

function setPath(obj: any, path: string, value: unknown) {
  const parts = path.split(".");
  let cur = obj;
  for (const k of parts.slice(0, -1)) cur = cur[k] ??= {};
  const last = parts[parts.length - 1];
  if (value === "" || value === null) delete cur[last];
  else cur[last] = value;
}

export function applyPatch(row: any, patch: Record<string, unknown>) {
  const payload: any = structuredClone(rowToPayload(row));
  for (const [path, value] of Object.entries(patch)) setPath(payload, path, value);
  const parsed = applicationSchema.safeParse(payload);
  const paths = Object.keys(patch);
  const legacyIssues = paths.filter((p) => p in LEGACY_COLUMNS && legacyIssue(p, patch[p])).map((p) => ({ path: p, message: legacyIssue(p, patch[p]) }));
  const issues = legacyIssues.length ? legacyIssues : parsed.success
    ? []
    : parsed.error.issues
        .map((i) => ({ path: i.path.join("."), message: i.message }))
        .filter((i) => paths.some((p) => i.path === p || i.path.startsWith(`${p}.`) || p.startsWith(`${i.path}.`)));
  return { issues, // An older application can fail the new schema on a field nobody is editing (a passport with no ID country yet).
  // That must not block the correction, so when the edited fields are fine the unparsed payload is used.
  data: parsed.success ? parsed.data : issues.length ? null : (payload as any), payload };
}

export function columnUpdates(row: any, patch: Record<string, unknown>, data: any) {
  const out: Record<string, unknown> = {};
  const get = (obj: any, path: string) => path.split(".").reduce((o, k) => o?.[k], obj);
  for (const path of Object.keys(patch)) {
    if (isTemplatePath(path)) {
      out.template_values = { ...(out.template_values ?? row.template_values ?? {}), [path.split(".")[1]]: get(data, path) };
    } else if (path in LEGACY_COLUMNS) {
      out[LEGACY_COLUMNS[path]] = String(patch[path]).trim() || null;
      if (path === "location.county") out.region = out[LEGACY_COLUMNS[path]]; // the region now carries what the county did
    } else {
      out[FIELD_COLUMNS[path]] = get(data, path) ?? null;
    }
  }
  return out;
}

export const flagView = (f: any) => ({
  id: f.id,
  path: f.path,
  message: f.message,
  severity: f.severity,
  status: f.status,
  addressed: !!f.addressed_at,
  createdAt: f.created_at,
  resolvedAt: f.resolved_at ?? undefined,
});

const PLAN_NAME: Record<string, string> = { standard: "Standard", premium: "Premium" };
// What the applicant is shown to pay. The account number is their application reference. `received` is money already
// credited to them (a part payment or a prepayment) and `balance` is what is still needed for the first month.
function paymentView(a: any, m: any, maxMonths: number, other: any) {
  const price = a.plan_snapshot?.priceOverride?.amount ?? a.price_at_submission;
  const received = Number(a.credit_kes ?? 0);
  return {
    method: m?.type ?? null, number: m?.number ?? null, account: m?.type === "paybill" ? a.reference_no : null, name: m?.name ?? null,
    amount: price, received, balance: Math.max(price - received, 0), months: price > 0 ? Math.floor(received / price) : 0, code: a.payment_code,
    // "Pay now" (M-Pesa STK Push): a PIN prompt on the phone, switched on in site_settings.mpesa.stk (supabase/set-mpesa.sql).
    stk: m?.stk === true && !!m?.number && a.status === "approved",
    maxMonths,
    // Another way to pay for sellers outside Kenya, written by an admin (supabase/set-payment-other.sql). Plain text only.
    other: other && typeof other.instructions === "string" && other.instructions.trim()
      ? { title: String(other.title ?? "Other ways to pay").slice(0, 80), instructions: other.instructions.slice(0, 1200), url: /^https:\/\//.test(String(other.url ?? "")) ? String(other.url).slice(0, 300) : null }
      : null,
  };
}

const PUBLIC_EVENTS = ["submitted", "under_review", "changes_requested", "approved", "payment_submitted", "activated", "rejected"];

export async function viewApplication(db: any, a: any) {
  const [{ data: docs }, { data: flags }, { data: events }, { data: cat }, { data: setting }, { data: prepay }, { data: otherPay }] = await Promise.all([
    db.from("application_documents").select("slot_key, storage_path, original_name, mime, size_bytes").eq("application_id", a.id).eq("verified", true),
    db.from("application_flags").select("*").eq("application_id", a.id).order("created_at"),
    db.from("application_events").select("type, created_at").eq("application_id", a.id).in("type", PUBLIC_EVENTS).order("created_at"),
    db.from("categories").select("id, name").eq("id", a.category_id).maybeSingle(),
    db.from("site_settings").select("value").eq("key", "mpesa").maybeSingle(),
    db.from("site_settings").select("value").eq("key", "max_prepay_months").maybeSingle(),
    db.from("site_settings").select("value").eq("key", "payment_other").maybeSingle(),
  ]);
  const maxMonths = Math.max(1, Math.min(24, Number(prepay?.value ?? 12) || 12));

  const paths = (docs ?? []).map((d: any) => d.storage_path);
  const signed = paths.length ? (await db.storage.from("applications").createSignedUrls(paths, 600)).data ?? [] : [];
  const urlOf = (p: string) => signed.find((s: any) => s.path === p)?.signedUrl ?? null;

  const showPay = a.status === "approved" || a.status === "payment_confirming";
  const m = setting?.value;
  return {
    referenceNo: a.reference_no,
    status: a.status,
    submittedAt: a.submitted_at,
    updatedAt: a.updated_at,
    category: { id: a.category_id, name: cat?.name ?? a.category_id },
    plan: { key: a.plan_key, name: PLAN_NAME[a.plan_key] ?? a.plan_key },
    priceAtSubmission: a.price_at_submission,
    owner: { fullName: a.owner_full_name, idType: a.owner_id_type, idCountry: a.owner_id_country, idNumber: a.owner_id_number },
    phone: a.phone,
    altPhone: a.alt_phone,
    email: a.email,
    business: {
      name: a.business_name, regNumber: a.reg_number, taxId: a.tax_id ?? a.kra_pin,
      yearEstablished: a.year_established,
      shortDescription: a.short_description,
      // Only older applications hold these; the page shows them so a flag on one can still be fixed.
      ...(a.sbp_number ? { sbpNumber: a.sbp_number, sbpExpiry: a.sbp_expiry } : {}),
      ...(a.kra_pin ? { kraPin: a.kra_pin } : {}),
      ...(a.reg_type ? { regType: a.reg_type } : {}),
    },
    templateValues: a.template_values,
    conditionalDocs: a.conditional_docs,
    location: { country: a.country, region: a.region ?? a.county, ...(a.county ? { county: a.county } : {}), town: a.town, address: a.address, lat: a.lat, lng: a.lng },
    contacts: { businessPhones: a.business_phones, whatsapp: a.whatsapp, website: a.website, socials: a.socials },
    documents: (docs ?? []).map((d: any) => ({ slot: d.slot_key, name: d.original_name, mime: d.mime, size: d.size_bytes, url: urlOf(d.storage_path) })),
    adminNote: a.admin_note,
    rejectionReason: a.status === "rejected" ? a.rejection_reason : null,
    // The Seller ID once the shop is live. This view is only reached with the reference number and an SMS code sent to the applicant's
    // phone, the same phone the login SMS went to, so it can be shown again here for a seller who lost that message.
    sellerId: a.status === "activated" ? a.seller_id ?? null : null,
    flags: (flags ?? []).map(flagView),
    events: (events ?? []).map((e: any) => ({ type: e.type, at: e.created_at })),
    payment: showPay
      ? paymentView(a, m, maxMonths, otherPay?.value)
      : null,
  };
}
