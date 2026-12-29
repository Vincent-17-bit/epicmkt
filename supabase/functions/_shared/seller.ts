import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { clientIp, corsHeaders, isDbDown, json, sendSms, serverError, sha256Hex, jsonBody } from "./http.ts";
import { HttpError } from "./errors.ts";
import { emailHtml } from "./emailTemplate.ts";
import { normalizePhone } from "./validate.ts";
import { otpMail, otpSms } from "./messages.ts";
import { deliverEmail, useDevOtp } from "./providers.ts";
import { cloudinaryConfigFromEnv, makeCloudinary, type CloudinaryClient } from "./cloudinary.ts";

export { corsHeaders, json, z };

export type Db = any;
export type Deps = {
  db: Db;
  anon: Db;
  sms: (to: string, message: string, also?: string | import("./providers.ts").WhatsappNotice) => Promise<boolean>;
  email: (to: string, subject: string, html: string) => Promise<boolean>;
  code: () => string;
  salt: string;
  cronSecret?: string;
  // Picture storage. Null when the CLOUDINARY_* secrets are not set; the media functions then answer media_not_configured.
  cloudinary?: CloudinaryClient | null;
};

export const SELLER_EMAIL_DOMAIN = "sellers.epicmkt.app";
export const sellerEmail = (sellerId: string) => `${sellerId.toLowerCase()}@${SELLER_EMAIL_DOMAIN}`;
export const GENERIC_AUTH = "Seller ID or password is incorrect.";
export const GENERIC_CODE = "That code is not valid or has expired.";
export const OTP_MINUTES = 10;

export const sellerIdSchema = z.string().trim().min(3).max(40).regex(/^[A-Za-z0-9-]+$/);
export const emailSchema = z.string().trim().toLowerCase().max(254).email();
// Where a code goes. "sms" is Africa's Talking to the phone number on the listing; "email" is the seller's verified email.
export const channelSchema = z.enum(["sms", "email"]);
// What a seller types on the sign-in and forgot-password screens: a Seller ID or an email address.
export const identifierSchema = z.string().trim().min(3).max(254).refine(
  (v) => (v.includes("@") ? emailSchema.safeParse(v).success : sellerIdSchema.safeParse(v).success),
);
// A phone number in any common form: Kenyan numbers (0712 345 678, 254712345678) become +254XXXXXXXXX, any other country must be
// written +CC... or 00CC.... Same rule as the database (normalize_phone_ke), so the number a code was sent to is exactly the number
// that gets saved.
export const phoneSchema = z.string().max(24).transform((v, ctx) => {
  const n = normalizePhone(v);
  if (!n) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "invalid_phone" });
    return z.NEVER;
  }
  return n;
});
export const codeSchema = z.string().trim().regex(/^[0-9]{6}$/);
export const passwordSchema = z.string().min(1).max(200);

export function realDeps(): Deps {
  const url = Deno.env.get("SUPABASE_URL")!;
  const opts = { auth: { persistSession: false, autoRefreshToken: false } };
  return {
    db: createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, opts),
    anon: createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, opts),
    // providers.ts decides live or mock in one place, the same for every function.
    sms: sendSms,
    email: async (to, subject, html) => (await deliverEmail(to, subject, html)).ok,
    code: () => (useDevOtp() ? "123456" : String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0")),
    salt: Deno.env.get("IP_HASH_SALT") ?? "",
    cronSecret: Deno.env.get("CRON_SECRET") ?? undefined,
    cloudinary: (() => { const cfg = cloudinaryConfigFromEnv((n) => Deno.env.get(n)); return cfg ? makeCloudinary(cfg) : null; })(),
  };
}

export const wrap = (fn: (req: Request) => Promise<Response>) => async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    return await fn(req);
  } catch (e) {
    return serverError(e);
  }
};

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await jsonBody(req);
  } catch {
    return null;
  }
}

export const hashIp = (req: Request, salt: string) => sha256Hex(salt + clientIp(req));

export async function rateOk(db: Db, key: string, max: number, seconds: number): Promise<boolean> {
  const r = await db.rpc("hit_rate_limit", { p_key: key, p_max: max, p_window_seconds: seconds });
  if (r.error && isDbDown(r.error)) throw new HttpError(503, "unavailable", { retryAfter: 30 });
  return r.data === true;
}

export const rateLimited = (retryAfter = 3600) => json({ error: "rate_limited", retryAfter }, 429);

export function sessionIdOf(jwt: string): string | null {
  try {
    const part = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, "=")));
    return typeof claims.session_id === "string" ? claims.session_id : null;
  } catch {
    return null;
  }
}

export type SellerCtx = {
  userId: string;
  sessionId: string | null;
  business: {
    id: string; seller_id: string; phone: string; name: string; status: string;
    login_email: string | null; login_email_verified_at: string | null; must_change_password: boolean | null;
  };
};

export async function authenticate(req: Request, db: Db): Promise<SellerCtx | Response> {
  const header = req.headers.get("authorization") ?? "";
  const jwt = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!jwt) return json({ error: "unauthorized" }, 401);
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data?.user?.id) return json({ error: "unauthorized" }, 401);
  const { data: business } = await db.from("businesses")
    .select("id, seller_id, phone, name, status, login_email, login_email_verified_at, must_change_password")
    .eq("user_id", data.user.id).neq("status", "deleted").maybeSingle();
  if (!business) return json({ error: "forbidden" }, 403);
  return { userId: data.user.id, sessionId: sessionIdOf(jwt), business };
}

// Checks the seller's current password. Five misses lock this check for 15 minutes, so a change screen can never be used to
// guess it. The count is its own: only a signed-in seller reaches this, and strangers failing to sign in must not block it. Returns the Response to send back when the check fails (locked, or wrong), or null when the password is right.
export async function confirmCurrentPassword(d: Deps, b: { seller_id: string }, password: string): Promise<Response | null> {
  const lockKey = `pw:${b.seller_id.toLowerCase()}`;
  const locked = (await d.db.rpc("auth_lock_remaining", { p_key: lockKey })).data as number;
  if (locked > 0) return json({ error: "locked", message: GENERIC_AUTH, retryAfter: locked }, 429);
  const { data: signedIn, error: pwError } = await d.anon.auth.signInWithPassword({ email: sellerEmail(b.seller_id), password });
  if (pwError || !signedIn?.session) {
    await d.db.rpc("auth_record_failure", { p_key: lockKey, p_max: 5, p_lock_seconds: 900 });
    return json({ error: "invalid_password", message: "That is not your current password." }, 401);
  }
  await d.db.rpc("auth_clear", { p_key: lockKey });
  return null;
}

// "+254712345678" -> "+2547*****678". Any country: the first four digits and the last three stay, the rest is hidden.
export const maskPhone = (phone: string) => {
  const m = String(phone ?? "").match(/^\+(\d{8,15})$/);
  if (!m) return String(phone ?? "");
  const d = m[1];
  return d.length >= 9 ? `+${d.slice(0, 4)}*****${d.slice(-3)}` : `+${"*".repeat(d.length - 3)}${d.slice(-3)}`;
};

// "jane.doe@example.com" -> "j*******@example.com"
export const maskEmail = (email: string) => email.replace(/^([^@])[^@]*(@.+)$/, (_m, a: string, rest: string) => `${a}*******${rest}`);

export const otpMessage = (code: string) => otpSms(code, OTP_MINUTES);

export const otpEmail = (code: string) => {
  const m = otpMail(code, OTP_MINUTES);
  return { subject: m.subject, html: emailHtml(m.text) };
};

// Sends a code to the chosen place. The email channel needs an address; "sms" uses the phone on the listing.
export async function sendOtp(d: Deps, channel: "sms" | "email", to: { phone: string; email?: string | null }, code: string): Promise<boolean> {
  if (channel === "email") {
    if (!to.email) return false;
    const m = otpEmail(code);
    return d.email(to.email, m.subject, m.html);
  }
  return d.sms(to.phone, otpMessage(code), code);
}

export type LoginBusiness = { id: string; seller_id: string; phone: string; status: string; user_id: string | null; login_email: string | null; login_email_verified_at: string | null };

// Finds a seller by Seller ID or by verified sign-in email. Null when there is no such live seller, so callers can answer
// the same way for every miss and never reveal which IDs or emails exist.
export async function findSeller(db: Db, identifier: string): Promise<LoginBusiness | null> {
  const id = identifier.trim();
  const q = db.from("businesses").select("id, seller_id, phone, status, user_id, login_email, login_email_verified_at");
  const { data } = id.includes("@")
    ? await q.eq("login_email", id.toLowerCase()).maybeSingle()
    : await q.eq("seller_id", id.toUpperCase()).maybeSingle();
  if (!data || data.status === "deleted") return null;
  if (id.includes("@") && !data.login_email_verified_at) return null;
  return data;
}

export const auditInsert = (db: Db, row: { business_id: string; actor_id: string; action: string; entity?: string; entity_id?: string; data?: unknown }) =>
  db.from("audit_log").insert({ actor_role: "seller", entity: "business", entity_id: row.business_id, data: {}, ...row });

export async function authenticateAdmin(req: Request, db: Db): Promise<{ userId: string } | Response> {
  const header = req.headers.get("authorization") ?? "";
  const jwt = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!jwt) return json({ error: "unauthorized" }, 401);
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data?.user?.id) return json({ error: "unauthorized" }, 401);
  const { data: admin } = await db.from("admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (!admin) return json({ error: "forbidden" }, 403);
  return { userId: data.user.id };
}
