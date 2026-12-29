// SMS (Africa's Talking) and email (Resend) delivery with an explicit mock mode.
//
// Mode: MESSAGING_MODE=mock|live wins; otherwise live in production or when a provider key is set, else mock.
//   mock  never touches the network, returns ok with a "mock-" provider id (used in development, tests, the seed).
//   live  needs the provider secrets; if one is missing the result is a clear failure, never a fake success.
// Secrets are read here, on the server, and never leave it. Message bodies are never logged.
import { countSms } from "./sms.ts";

export type Delivery = {
  ok: boolean;
  mock: boolean;
  providerId?: string;
  costKes?: number;
  error?: string;
};

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
export type DeliveryDeps = { fetch?: FetchLike };

export const isProduction = () => Deno.env.get("APP_ENV") === "production";

export function messagingMode(): "live" | "mock" {
  const forced = Deno.env.get("MESSAGING_MODE");
  if (forced === "live" || forced === "mock") return forced;
  // A project that holds a provider key means to send, even if APP_ENV was never set.
  return isProduction() || Deno.env.get("AT_API_KEY") || Deno.env.get("RESEND_API_KEY") ? "live" : "mock";
}
export const isMockMode = () => messagingMode() === "mock";

/**
 * The development shortcut for one-time codes: the fixed code 123456 and no SMS.
 * Only when MESSAGING_MODE=mock is set on purpose and this is not production. A missing setting must never
 * turn on a code that anyone can guess.
 */
export const useDevOtp = () => !isProduction() && Deno.env.get("MESSAGING_MODE") === "mock";

/** KES per SMS part in mock mode, close to the real Africa's Talking price, so cost columns look plausible. */
export const MOCK_SMS_COST_KES = 0.8;

const TIMEOUT_MS = 10_000;
const E164 = /^\+[1-9]\d{7,14}$/;

const AT_OK = new Set([100, 101, 102]); // Processed, Sent, Queued

/** Africa's Talking answers HTTP 201 even when a recipient fails, so the per-recipient status decides. */
export async function deliverSms(to: string, message: string, deps: DeliveryDeps = {}): Promise<Delivery> {
  if (!E164.test(to)) return { ok: false, mock: false, error: "invalid_phone" };
  if (!message.trim()) return { ok: false, mock: false, error: "empty_message" };

  if (messagingMode() === "mock") {
    return { ok: true, mock: true, providerId: `mock-${crypto.randomUUID()}`, costKes: Math.round(countSms(message).segments * MOCK_SMS_COST_KES * 100) / 100 };
  }

  // Trimmed: a space or line break pasted into a secret makes the provider refuse the login.
  const key = Deno.env.get("AT_API_KEY")?.trim();
  const username = Deno.env.get("AT_USERNAME")?.trim();
  if (!key || !username) return { ok: false, mock: false, error: "sms_not_configured" };
  const sender = Deno.env.get("AT_SENDER")?.trim();
  const host = username === "sandbox" ? "api.sandbox.africastalking.com" : "api.africastalking.com";
  const body = new URLSearchParams({ username, to, message });
  if (sender) body.set("from", sender);

  try {
    const r = await (deps.fetch ?? fetch)(`https://${host}/version1/messaging`, {
      method: "POST",
      headers: { apiKey: key, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!r.ok) return { ok: false, mock: false, error: `provider_http_${r.status}` };
    const data = await r.json().catch(() => null);
    const recipient = data?.SMSMessageData?.Recipients?.[0];
    // When the whole request is refused (InvalidSenderId, for one) the list is empty and the reason is in Message.
    if (!recipient) {
      const reason = String(data?.SMSMessageData?.Message ?? "");
      return { ok: false, mock: false, error: /^[A-Za-z]{3,40}$/.test(reason) ? `at_${reason}` : "provider_no_recipient" };
    }
    if (!AT_OK.has(Number(recipient.statusCode))) {
      return { ok: false, mock: false, error: `at_${String(recipient.status ?? recipient.statusCode ?? "failed").replace(/[^A-Za-z0-9_]/g, "")}` };
    }
    const cost = Number(String(recipient.cost ?? "").replace(/[^0-9.]/g, ""));
    return {
      ok: true,
      mock: false,
      providerId: typeof recipient.messageId === "string" ? recipient.messageId : undefined,
      costKes: Number.isFinite(cost) && String(recipient.cost ?? "").trim() !== "" ? cost : undefined,
    };
  } catch {
    return { ok: false, mock: false, error: "provider_unreachable" };
  }
}

export async function deliverEmail(to: string | undefined, subject: string, html: string, deps: DeliveryDeps = {}): Promise<Delivery> {
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { ok: false, mock: false, error: "invalid_email" };

  if (messagingMode() === "mock") return { ok: true, mock: true, providerId: `mock-${crypto.randomUUID()}` };

  const key = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("MAIL_FROM");
  if (!key || !from) return { ok: false, mock: false, error: "email_not_configured" };

  try {
    const r = await (deps.fetch ?? fetch)("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, html }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!r.ok) return { ok: false, mock: false, error: `provider_http_${r.status}` };
    const data = await r.json().catch(() => null);
    return { ok: true, mock: false, providerId: typeof data?.id === "string" ? data.id : undefined };
  } catch {
    return { ok: false, mock: false, error: "provider_unreachable" };
  }
}

// ---------------------------------------------------------------------------
// WhatsApp (through Twilio) when SMS cannot reach a number. WhatsApp only allows messages a business starts as
// pre-approved templates, so each kind of message has its own, and a kind without one stays SMS only.
// Passwords never go this way, and neither do marketing messages.
// ---------------------------------------------------------------------------

export type WhatsappKind = "code" | "reference" | "seller_login" | "phone_changed" | "application_update" | "seller_update";
/** `value` fills {{1}} in the templates that have it: the code, the reference number(s) or the Seller ID. */
export type WhatsappNotice = { kind: WhatsappKind; value?: string };

const TEMPLATE_SECRET: Record<WhatsappKind, string> = {
  code: "TWILIO_OTP_TEMPLATE_SID",
  reference: "TWILIO_REFERENCE_TEMPLATE_SID",
  seller_login: "TWILIO_LOGIN_TEMPLATE_SID",
  phone_changed: "TWILIO_PHONE_CHANGED_TEMPLATE_SID",
  application_update: "TWILIO_APPLICATION_UPDATE_TEMPLATE_SID",
  seller_update: "TWILIO_SELLER_UPDATE_TEMPLATE_SID",
};

/** SMS refusals that concern this number, so another route can help. Credit or login faults are not among them. */
const SMS_CANNOT_REACH = new Set([
  "at_UserInBlacklist", "at_InvalidPhoneNumber", "at_UnsupportedNumberType", "at_CouldNotRoute",
  "at_DoNotDisturbRejection", "provider_http_409",
]);

const env = (name: string) => Deno.env.get(name)?.trim() ?? "";

/** Null until the account secrets and this kind's template are set: without them nothing about SMS changes. */
function twilio(kind: WhatsappKind) {
  const c = {
    account: env("TWILIO_ACCOUNT_SID"), key: env("TWILIO_API_KEY"), secret: env("TWILIO_API_SECRET"),
    from: env("TWILIO_WHATSAPP_FROM").replace(/^whatsapp:/, ""), template: env(TEMPLATE_SECRET[kind]),
  };
  return Object.values(c).every(Boolean) ? c : null;
}

export async function deliverWhatsapp(to: string, notice: WhatsappNotice, deps: DeliveryDeps = {}): Promise<Delivery> {
  if (!E164.test(to)) return { ok: false, mock: isMockMode(), error: "invalid_phone" };
  if (isMockMode()) return { ok: true, mock: true, providerId: `mock-wa-${crypto.randomUUID()}` };
  const c = twilio(notice.kind);
  if (!c) return { ok: false, mock: false, error: "whatsapp_not_configured" };
  const form = new URLSearchParams({ To: `whatsapp:${to}`, From: `whatsapp:${c.from}`, ContentSid: c.template });
  if (notice.value) form.set("ContentVariables", JSON.stringify({ 1: notice.value }));
  try {
    const res = await (deps.fetch ?? fetch)(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(c.account)}/Messages.json`, {
      method: "POST",
      headers: { Authorization: `Basic ${btoa(`${c.key}:${c.secret}`)}`, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: form,
      signal: AbortSignal.timeout(10_000),
    });
    const data = await res.json().catch(() => null);
    // Twilio's error number only: its error text can repeat the phone number.
    if (!res.ok) return { ok: false, mock: false, error: Number.isInteger(data?.code) ? `twilio_${data.code}` : `twilio_http_${res.status}` };
    if (data?.status === "failed" || data?.status === "undelivered") return { ok: false, mock: false, error: `twilio_${data.error_code ?? data.status}` };
    return { ok: true, mock: false, providerId: `whatsapp:${data?.sid ?? ""}` };
  } catch (_) {
    return { ok: false, mock: false, error: "twilio_unreachable" };
  }
}

/**
 * Sends a message to a phone, with WhatsApp as the other route. Numbers starting with a prefix in
 * WHATSAPP_FIRST_PREFIXES ("+44,+1": countries your SMS cannot reach) get WhatsApp first and SMS if that fails;
 * all others get SMS first. A login message is different: the password can only go by SMS, so SMS is always tried,
 * WhatsApp only adds the Seller ID, and the answer is the SMS answer so the admin still sees an undelivered password.
 */
export async function deliverMessage(to: string, message: string, notice?: WhatsappNotice, deps: DeliveryDeps = {}): Promise<Delivery> {
  if (!notice || isMockMode() || !twilio(notice.kind)) return deliverSms(to, message, deps);
  const login = notice.kind === "seller_login";
  const first = env("WHATSAPP_FIRST_PREFIXES").split(",").map((p) => p.trim()).filter((p) => /^\+\d{1,7}$/.test(p)).some((p) => to.startsWith(p));
  const whatsapp = async () => {
    const wa = await deliverWhatsapp(to, notice, deps);
    if (!wa.ok) console.error("whatsapp_failed", notice.kind, wa.error);
    return wa;
  };
  if (first && !login) {
    const wa = await whatsapp();
    return wa.ok ? wa : deliverSms(to, message, deps);
  }
  const sms = await deliverSms(to, message, deps);
  if (sms.ok ? !(login && first) : !(first || SMS_CANNOT_REACH.has(sms.error ?? ""))) return sms;
  const wa = await whatsapp();
  return wa.ok && !login ? wa : sms;
}
