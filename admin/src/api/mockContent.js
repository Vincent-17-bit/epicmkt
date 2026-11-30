import { ApiError } from "./errors.js";
import { MIN_REASON } from "../lib/content.js";

// Demo stand-in for the admin_legal_*, admin_faq* and admin_support_* functions of migration 0170: same rules, same errors, in memory.
const wait = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const CONFIG = { defaultLocale: "en", locales: ["en", "sw"] };
const E164 = /^\+[1-9][0-9]{6,14}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
let seq = 3;
const guard = (reason) => { if (String(reason ?? "").trim().length < MIN_REASON) throw new ApiError("reason_required"); return String(reason).trim(); };
const checkLocale = (locale, region) => {
  if (!CONFIG.locales.includes(String(locale ?? "").toLowerCase())) throw new ApiError("unknown_locale");
  if (!(region === "" || /^[A-Z]{2}$/.test(region ?? ""))) throw new ApiError("bad_region");
};

let versions = [
  { id: "lv1", key: "terms", locale: "en", region: "", version: "2026-01-10.1", title: "Terms of Service", body: "## Acceptance of these terms\n\nThese Terms form a binding agreement between you and EpicMKT.", key_points: ["A directory, not a shop"], reason: "Seeded", published_at: "2026-01-10T09:00:00Z", seq: 1 },
  { id: "lv2", key: "privacy", locale: "en", region: "", version: "2026-01-10.1", title: "Privacy Policy", body: "## What we collect\n\nWe collect the details you give us and basic usage data.", key_points: ["We never sell your data"], reason: "Seeded", published_at: "2026-01-10T09:00:00Z", seq: 2 },
];
let faqs = [
  { id: "f1", locale: "en", region: "", group_key: "shoppers", group_title: "For shoppers", question: "How do I buy from a business?", answer: "Contact the business using the Call, WhatsApp or Directions buttons.", link_to: null, link_label: null, sort: 10, published: true, updated_at: "2026-01-10T09:00:00Z" },
  { id: "f2", locale: "en", region: "", group_key: "shoppers", group_title: "For shoppers", question: "Is it free to search?", answer: "Yes. Searching and contacting businesses costs you nothing.", link_to: "/contact", link_label: "Contact EpicMKT", sort: 20, published: true, updated_at: "2026-01-10T09:00:00Z" },
];
let support = { phone: "+254700000000", whatsapp: "+254700000000", email: "support@epicmkt.test", hours: "Mon to Fri, 8am to 6pm", channels: [], openingHours: { timeZone: "Africa/Nairobi", days: [{ days: [1, 2, 3, 4, 5], open: "08:00", close: "18:00" }] } };

export async function getContentConfig() { await wait(); return { ...CONFIG, locales: [...CONFIG.locales] }; }
export async function listLegalVersions({ key = null } = {}) {
  await wait();
  return versions.filter((v) => !key || v.key === key).sort((a, b) => a.key.localeCompare(b.key) || a.locale.localeCompare(b.locale) || a.region.localeCompare(b.region) || b.seq - a.seq)
    .map(({ body, ...rest }) => ({ ...rest, chars: body.length }));
}
export async function getLegalVersion(id) {
  await wait();
  const row = versions.find((v) => v.id === id);
  if (!row) throw new ApiError("not_found");
  return { ...row };
}
export async function saveLegalVersion({ key, locale, region = "", title, body, keyPoints = [], reason }) {
  await wait();
  const why = guard(reason);
  if (!["terms", "privacy"].includes(key)) throw new ApiError("bad_key");
  const loc = String(locale ?? "").toLowerCase();
  checkLocale(loc, region);
  if (!Array.isArray(keyPoints) || keyPoints.length > 10 || keyPoints.some((p) => typeof p !== "string" || !p.length || p.length > 300)) throw new ApiError("bad_key_points");
  if (String(title ?? "").trim().length < 3 || String(body ?? "").length < 20) throw new ApiError("too_short");
  const last = versions.filter((v) => v.key === key && v.locale === loc && v.region === region).sort((a, b) => b.seq - a.seq)[0];
  if (last && last.title === title.trim() && last.body === body && JSON.stringify(last.key_points) === JSON.stringify(keyPoints)) throw new ApiError("no_change");
  const day = new Date().toISOString().slice(0, 10);
  const n = versions.filter((v) => v.key === key && v.locale === loc && v.region === region && v.version.startsWith(`${day}.`)).length + 1;
  const row = { id: `lv${++seq}`, key, locale: loc, region, version: `${day}.${n}`, title: title.trim(), body, key_points: keyPoints, reason: why, published_at: new Date().toISOString(), seq };
  versions = [...versions, row];
  return { id: row.id, version: row.version };
}
export async function listSiteFaqs({ locale = null, region = null } = {}) {
  await wait();
  return faqs.filter((f) => (locale == null || f.locale === locale) && (region == null || f.region === region)).sort((a, b) => a.locale.localeCompare(b.locale) || a.region.localeCompare(b.region) || a.sort - b.sort).map((f) => ({ ...f }));
}
export async function saveSiteFaq({ id = null, locale, region = "", groupKey, groupTitle, question, answer, linkTo = null, linkLabel = null, published = true, reason }) {
  await wait();
  guard(reason);
  const loc = String(locale ?? "").toLowerCase();
  checkLocale(loc, region);
  const to = String(linkTo ?? "").trim() || null, label = String(linkLabel ?? "").trim() || null;
  if ((to === null) !== (label === null)) throw new ApiError("link_needs_both");
  const fields = { locale: loc, region, group_key: groupKey, group_title: String(groupTitle).trim(), question: String(question).trim(), answer: String(answer).trim(), link_to: to, link_label: label, published: Boolean(published), updated_at: new Date().toISOString() };
  if (id == null) {
    const top = Math.max(0, ...faqs.filter((f) => f.locale === loc && f.region === region).map((f) => f.sort));
    const row = { id: `f${++seq}`, sort: top + 10, ...fields };
    faqs = [...faqs, row];
    return row.id;
  }
  if (!faqs.some((f) => f.id === id)) throw new ApiError("not_found");
  faqs = faqs.map((f) => (f.id === id ? { ...f, ...fields } : f));
  return id;
}
export async function reorderSiteFaqs({ ids, reason }) {
  await wait();
  guard(reason);
  const rows = faqs.filter((f) => ids.includes(f.id));
  if (rows.length !== ids.length || new Set(rows.map((f) => `${f.locale}|${f.region}`)).size !== 1) throw new ApiError("mixed_or_missing");
  faqs = faqs.map((f) => (ids.includes(f.id) ? { ...f, sort: (ids.indexOf(f.id) + 1) * 10 } : f));
}
export async function deleteSiteFaq({ id, reason }) {
  await wait();
  guard(reason);
  if (!faqs.some((f) => f.id === id)) throw new ApiError("not_found");
  faqs = faqs.filter((f) => f.id !== id);
}
export async function getSupportConfig() { await wait(); return structuredClone(support); }
export async function saveSupportConfig({ value, reason }) {
  await wait();
  guard(reason);
  const v = value ?? {};
  for (const k of ["phone", "whatsapp"]) if (String(v[k] ?? "").trim() && !E164.test(v[k].trim())) throw new ApiError(`invalid_support:${k}`);
  if (String(v.email ?? "").trim() && !EMAIL.test(v.email.trim())) throw new ApiError("invalid_support:email");
  if (String(v.hours ?? "").length > 200) throw new ApiError("invalid_support:hours");
  const channels = v.channels ?? [];
  if (channels.length > 10) throw new ApiError("invalid_support:channels");
  for (const c of channels) {
    if (!["phone", "whatsapp", "sms", "email", "telegram", "link"].includes(c.kind)) throw new ApiError("invalid_support:channel_kind");
    const ok = ["phone", "whatsapp", "sms"].includes(c.kind) ? E164.test(c.value) : c.kind === "email" ? EMAIL.test(c.value) : c.kind === "link" ? /^https:\/\/\S+$/.test(c.value) : /^@?[A-Za-z0-9_]{4,32}$/.test(c.value);
    if (!ok) throw new ApiError("invalid_support:channel_value");
    if (String(c.label ?? "").length > 60) throw new ApiError("invalid_support:channel_label");
  }
  const oh = v.openingHours ?? null;
  if (oh) {
    let zoneOk = true;
    try { new Intl.DateTimeFormat("en", { timeZone: oh.timeZone }); } catch { zoneOk = false; }
    if (!oh.timeZone || !zoneOk) throw new ApiError("invalid_support:time_zone");
    for (const d of oh.days ?? []) if (!d.days?.length || !TIME.test(d.open) || !TIME.test(d.close) || d.open >= d.close) throw new ApiError("invalid_support:hours_days");
  }
  support = { phone: String(v.phone ?? "").trim(), whatsapp: String(v.whatsapp ?? "").trim(), email: String(v.email ?? "").trim(), hours: String(v.hours ?? "").trim(), channels: channels.map((c) => ({ kind: c.kind, value: c.value.trim(), ...(c.label ? { label: c.label.trim() } : {}) })), openingHours: oh ? { timeZone: oh.timeZone, days: oh.days ?? [] } : undefined };
  return structuredClone(support);
}
