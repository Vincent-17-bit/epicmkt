import { z } from "npm:zod@3";
import { parsePhoneNumberFromString } from "npm:libphonenumber-js@1.13.17/min";

export const MAX_FILES = 14;
export const SLOT_LIMITS = { image: 10 * 1024 * 1024, pdf: 8 * 1024 * 1024 };
export const ALLOWED_EXT: Record<string, string[]> = {
  "application/pdf": ["pdf"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
};
export const MIME_BY_KIND: Record<string, string> = {
  pdf: "application/pdf", jpg: "image/jpeg", png: "image/png", webp: "image/webp",
};

export const clean = (s: string) => s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
const noLinks = (s: string) => !/(https?:\/\/|www\.)/i.test(s);
const noEmoji = (s: string) => !/\p{Extended_Pictographic}/u.test(s);

export function normalizePhone(raw: string): string | null {
  const s = String(raw ?? "").replace(/[\s\-().]/g, '');
  // Kenyan numbers in local or 254 form: 0712345678, 254712345678
  let m = s.match(/^(?:2540|254|0)([1-9]\d{8})$/);
  if (m) return `+254${m[1]}`;
  // Any other country: +CC... or 00CC..., 8 to 15 digits, first digit not 0
  m = s.match(/^(?:\+|00)([1-9]\d{7,14})$/);
  if (!m) return null;
  // Drop the national "0" people leave after the country code (+256 0772...); countries that keep it (Italy) still do.
  const p = parsePhoneNumberFromString(`+${m[1]}`);
  return p?.isValid() ? p.number : `+${m[1]}`;
}

const isZone = (v: string) => { try { new Intl.DateTimeFormat("en", { timeZone: v }); return true; } catch { return false; } };
const text = (min: number, max: number) => z.string().transform(clean).pipe(z.string().min(min).max(max));

const phone = z.string().max(24).transform((v, ctx) => {
  const n = normalizePhone(v);
  if (!n) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Enter a valid phone number with its country code, for example +44 20 7946 0958" });
    return z.NEVER;
  }
  return n;
});
const optionalPhone = z.union([z.literal(""), z.undefined(), phone]).transform((v) => (v === "" ? undefined : v));
const optionalUrl = z
  .union([z.literal(""), z.undefined(), z.string().url().max(200).refine((u) => /^https?:\/\//i.test(u), "Use http or https")])
  .transform((v) => (v === "" ? undefined : v));

export const ID_TYPES = ["passport", "national_id", "drivers_licence", "residence_permit"];
// Legacy value kept so applications sent before the global form still read back and validate.
const LEGACY_ID_TYPES = ["maisha_card"];
const iso2 = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Choose a country");

export const applicationSchema = z
  .object({
    categoryId: z.string().regex(/^[a-z0-9-]{2,50}$/),
    planKey: z.enum(["standard", "premium"]),
    owner: z.object({
      fullName: text(3, 80).refine(noLinks, "No links").refine(noEmoji, "No emoji"),
      idType: z.enum([...ID_TYPES, ...LEGACY_ID_TYPES] as [string, ...string[]]),
      idCountry: iso2,
      idNumber: z.string().transform((v) => v.replace(/[\s\-./\\·]/g, "").toUpperCase()),
    }),
    phone,
    altPhone: optionalPhone,
    email: z.string().trim().toLowerCase().email().max(120),
    business: z.object({
      name: text(3, 60).refine(noLinks, "No links").refine(noEmoji, "No emoji"),
      regNumber: text(0, 40).optional(),
      taxId: text(0, 40).optional(),
      yearEstablished: z.coerce.number().int().min(1900).max(new Date().getFullYear()).optional(),
      shortDescription: text(0, 160).refine(noLinks, "No links").optional(),
    }),
    location: z.object({
      country: iso2,
      region: text(0, 60).optional(),
      town: text(2, 60),
      address: text(3, 160),
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    }),
    contacts: z.object({
      businessPhones: z.array(phone).min(1).max(3),
      whatsapp: phone,
      website: optionalUrl,
      socials: z.record(z.string().max(200)).default({}),
    }),
    timezone: z.string().max(64).refine(isZone, "Unknown time zone").optional(),
    currency: z.enum(["KES", "USD"]).optional(),
    templateValues: z.record(z.unknown()).default({}).refine((v) => JSON.stringify(v).length <= 8000, "Too large"),
    conditionalDocs: z.record(z.boolean()).default({}),
    termsVersion: z.string().max(40),
    privacyVersion: z.string().max(40),
    agreeTerms: z.literal(true),
    agreePrivacy: z.literal(true),
    authorised: z.literal(true),
  })
  .superRefine((p, ctx) => {
    // Any government ID in the world: formats differ by country, so we only check it is a plausible number.
    if (!/^[\p{L}\p{N}]{4,30}$/u.test(p.owner.idNumber))
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["owner", "idNumber"], message: "Enter the number exactly as printed on the document (4 to 30 letters or digits; dots, dashes and spaces are fine)" });
  });

type Cat = { extra_docs: { key: string; rule: "required" | "conditional" | "optional" }[] };

// Global slots: a government photo ID and one proof of the business. The back of the ID and a workplace photo are optional.
// Older applications used sbp / signboard / br_cert / kra_pin_cert, which stay valid slot names so they can still be corrected.
export function requiredSlots(
  cat: Cat,
  p: { ownerIdType?: string; registered?: boolean; conditionalDocs?: Record<string, boolean> },
): string[] {
  const slots = ["owner_id_front", "business_proof"];
  for (const d of cat.extra_docs) {
    if (d.rule === "required") slots.push(`cat_${d.key}`);
    else if (d.rule === "conditional" && p.conditionalDocs?.[d.key]) slots.push(`cat_${d.key}`);
  }
  return slots;
}

export function allowedSlots(cat: Cat): string[] {
  return ["owner_id_front", "owner_id_back", "business_proof", "workplace_photo",
    "sbp", "signboard", "br_cert", "kra_pin_cert",
    ...cat.extra_docs.map((d) => `cat_${d.key}`)];
}
