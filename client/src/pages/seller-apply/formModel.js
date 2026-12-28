import { get, set } from "react-hook-form";
import { applicationSchema, isRealPhone } from "../../shared/validators.js";
import { idNumberError } from "./idTypes.js";

// Four steps. `docs` lists which document groups (see slots.js) are uploaded on that step.
export const STEPS = [
  {
    id: "business",
    title: "Your business",
    short: "Business",
    paths: ["categoryId", "business.name", "business.shortDescription", "templateValues"]
  },
  {
    id: "you",
    title: "About you",
    short: "You",
    paths: ["owner", "phone", "altPhone", "email"],
    docs: (group) => group === "You"
  },
  {
    id: "place",
    title: "Location and proof",
    short: "Location",
    paths: ["location", "contacts", "business.regNumber", "business.taxId", "conditionalDocs"],
    docs: (group) => group !== "You"
  },
  { id: "send", title: "Package and send", short: "Send", paths: ["planKey", "agreeTerms", "agreePrivacy", "authorised"] }
];

export const emptyValues = () => ({
  categoryId: "",
  planKey: "",
  owner: { fullName: "", idType: "passport", idCountry: "", idNumber: "" },
  phone: "",
  altPhone: "",
  email: "",
  business: {
    name: "",
    regNumber: "",
    taxId: "",
    shortDescription: ""
  },
  location: { country: "", region: "", town: "", address: "", lat: null, lng: null },
  contacts: {
    businessPhones: [""],
    whatsapp: "",
    whatsappSame: true,
    website: "",
    socials: { facebook: "", instagram: "", x: "", tiktok: "" }
  },
  currency: "KES",
  templateValues: {},
  conditionalDocs: {},
  termsVersion: "",
  privacyVersion: "",
  agreeTerms: false,
  agreePrivacy: false,
  authorised: false
});

const blank = (v) => v === "" || v === null || v === undefined;

function prune(value) {
  if (typeof value === "string") return value.trim() === "" ? undefined : value.trim();
  if (Array.isArray(value)) return value.map(prune).filter((v) => v !== undefined);
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const p = prune(v);
      if (p !== undefined) out[k] = p;
    }
    return out;
  }
  return value === null ? undefined : value;
}

export const fieldVisible = (field, values) =>
  !field.showIf || values?.[field.showIf.field] === field.showIf.equals;

export function templatePayload(cat, values = {}) {
  const out = {};
  for (const f of cat?.template ?? []) {
    if (!fieldVisible(f, values)) continue;
    const v = prune(values[f.key]);
    if (v === undefined || (Array.isArray(v) && v.length === 0)) continue;
    out[f.key] = v;
  }
  return out;
}

/** The device's own time zone, which is the shop's unless the seller changes it later. */
const deviceZone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined; } catch { return undefined; }
};

export function toPayload(values, cat) {
  const b = values.business;
  const raw = {
    categoryId: values.categoryId,
    planKey: values.planKey,
    owner: values.owner,
    phone: values.phone,
    altPhone: values.altPhone,
    email: values.email,
    business: {
      name: b.name,
      regNumber: b.regNumber,
      taxId: b.taxId,
      shortDescription: b.shortDescription
    },
    location: values.location,
    contacts: {
      businessPhones: values.contacts.businessPhones,
      whatsapp: values.contacts.whatsappSame ? values.contacts.businessPhones[0] : values.contacts.whatsapp,
      website: values.contacts.website,
      socials: values.contacts.socials
    },
    timezone: deviceZone(),
    currency: values.currency === "USD" ? "USD" : "KES",
    templateValues: templatePayload(cat, values.templateValues),
    conditionalDocs: values.conditionalDocs,
    termsVersion: values.termsVersion,
    privacyVersion: values.privacyVersion,
    agreeTerms: values.agreeTerms,
    agreePrivacy: values.agreePrivacy,
    authorised: values.authorised
  };
  return prune(raw);
}

export const LABELS = {
  categoryId: "Business type",
  planKey: "Package",
  "owner.fullName": "Full names",
  "owner.idNumber": "ID number",
  "owner.idCountry": "Country that issued the ID",
  phone: "Phone number",
  altPhone: "Alternative phone",
  email: "Email address",
  "business.name": "Business name",
  "business.regNumber": "Business registration number",
  "business.taxId": "Tax ID",
  "business.yearEstablished": "Year established",
  "business.shortDescription": "Short description",
  "location.country": "Country",
  "location.region": "State, province or region",
  "location.town": "City or town",
  "location.address": "Address or landmark",
  "location.lat": "Map pin",
  "location.lng": "Map pin",
  "contacts.businessPhones": "Business phone",
  "contacts.whatsapp": "WhatsApp number",
  "contacts.website": "Website"
};

const FORMAT = {
  "owner.fullName": "Enter your full names as on your ID",
  "owner.idNumber": "Enter the number exactly as printed on the document",
  "business.name": "Use 3 to 60 characters, with no emoji or links",
  "business.shortDescription": "Keep it under 160 characters, with no links",
  email: "Enter a valid email address",
  "contacts.website": "Enter a full web address starting with https://"
};

const MISSING = {
  "location.lat": "Drop the pin on the map",
  "location.lng": "Drop the pin on the map",
  "owner.idCountry": "Choose the country that issued your ID",
  "location.country": "Choose your country",
  planKey: "Choose a package",
  categoryId: "Choose your business type",
  agreeTerms: "Open and read the Seller Terms and Rules to continue",
  agreePrivacy: "Open and read the Privacy Notice to continue",
  authorised: "Confirm this declaration to continue"
};

export function friendly(issue) {
  const path = issue.path.join(".").replace(/\.\d+$/, "");
  if (issue.code === "custom") return issue.message;
  if (MISSING[path]) return MISSING[path];
  const label = LABELS[path] ?? "This field";
  const empty =
    issue.code === "invalid_type" ||
    (issue.code === "too_small" && issue.origin === "string" && Number(issue.minimum) <= 1);
  if (empty) return `${label} is required`;
  if (path.startsWith("contacts.businessPhones") || ["phone", "altPhone", "contacts.whatsapp"].includes(path))
    return PHONE_HELP;
  return FORMAT[path] ?? `${label}: please check this`;
}

export const requiredTemplateMissing = (cat, values = {}) =>
  (cat?.template ?? []).filter((f) => {
    if (!f.required || !fieldVisible(f, values)) return false;
    const v = values[f.key];
    if (f.type === "boolean") return v !== true && v !== false;
    return blank(v) || (Array.isArray(v) && v.length === 0);
  });

export const PHONE_HELP = "Enter a valid phone number. Choose the country, then type the number as it is written there.";

/** [path, message] pairs for the business phones and the WhatsApp number, one per offending input. */
export function phoneErrors(contacts = {}) {
  const out = [];
  const phones = Array.isArray(contacts.businessPhones) && contacts.businessPhones.length ? contacts.businessPhones : [""];
  phones.forEach((raw, i) => {
    const v = String(raw ?? "").trim();
    if (!v) {
      if (i === 0) out.push(["contacts.businessPhones.0", "Enter your business phone number"]);
    } else if (!isRealPhone(v)) {
      out.push([`contacts.businessPhones.${i}`, PHONE_HELP]);
    }
  });
  if (!contacts.whatsappSame) {
    const w = String(contacts.whatsapp ?? "").trim();
    if (!w) out.push(["contacts.whatsapp", "Enter your WhatsApp number, or tick \"Same as my first business phone\""]);
    else if (!isRealPhone(w)) out.push(["contacts.whatsapp", PHONE_HELP]);
  }
  return out;
}

/**
 * The schema runs its cross-field checks only once every single field is valid, so a person would fix three
 * mistakes and then be told about a fourth. These run on their own so every problem shows at once.
 * The server still enforces the same rules.
 */
export function crossChecks(values) {
  const out = [];
  const idMessage = idNumberError(values.owner?.idType, values.owner?.idNumber);
  if (idMessage) out.push(["owner.idNumber", idMessage]);
  return out;
}

export function validateAll(values, cat) {
  const errors = {};
  const add = (path, message) => {
    if (!get(errors, path)) set(errors, path, { type: "validation", message });
  };
  const parsed = applicationSchema.safeParse(toPayload(values, cat));
  // Phones are checked field by field below, so each message lands on the box that caused it.
  const isPhonePath = (path) => path === "contacts.whatsapp" || path === "contacts.businessPhones" || path.startsWith("contacts.businessPhones.");
  if (!parsed.success) parsed.error.issues.forEach((i) => {
    const path = i.path.join(".");
    if (!isPhonePath(path)) add(path, friendly(i));
  });
  crossChecks(values).forEach(([path, message]) => add(path, message));
  phoneErrors(values.contacts).forEach(([path, message]) => add(path, message));
  for (const f of requiredTemplateMissing(cat, values.templateValues)) add(`templateValues.${f.key}`, `${f.label} is required`);
  return errors;
}

export const makeResolver = (getCat) => async (values) => ({
  values,
  errors: validateAll(values, getCat(values.categoryId))
});

export const stepHasErrors = (errors, step) => step.paths.some((p) => !!get(errors, p));

export function flattenErrors(errors, prefix = "") {
  const out = [];
  for (const [k, v] of Object.entries(errors ?? {})) {
    if (!v) continue;
    const path = prefix ? `${prefix}.${k}` : k;
    if (typeof v.message === "string") out.push({ path, message: v.message });
    else out.push(...flattenErrors(v, path));
  }
  return out;
}
