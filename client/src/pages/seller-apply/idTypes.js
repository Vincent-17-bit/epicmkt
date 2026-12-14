import { faAddressCard, faCar, faPassport, faIdBadge } from "@fortawesome/free-solid-svg-icons";

// One place that knows how each kind of ID is labelled and uploaded. ID formats differ in every country, so the number is only
// checked for being plausible (4 to 30 letters or digits in any script; separators such as dots, dashes and slashes are ignored); the reviewer compares it with the photo.
// The same rules are enforced again on the server (supabase/functions/_shared/validate.ts).
export const ID_TYPES = {
  passport: {
    label: "Passport",
    blurb: "Accepted from any country",
    icon: faPassport,
    numberLabel: "Passport number",
    hasBack: false,
    frontLabel: "Passport photo page",
    backLabel: "",
    why: "To confirm who owns the business."
  },
  national_id: {
    label: "National ID card",
    blurb: "Government-issued identity card",
    icon: faAddressCard,
    numberLabel: "ID number",
    hasBack: true,
    frontLabel: "ID card, front",
    backLabel: "ID card, back",
    why: "To confirm who owns the business."
  },
  drivers_licence: {
    label: "Driver's licence",
    blurb: "Photo licence from any country",
    icon: faCar,
    numberLabel: "Licence number",
    hasBack: true,
    frontLabel: "Driver's licence, front",
    backLabel: "Driver's licence, back",
    why: "To confirm who owns the business."
  },
  residence_permit: {
    label: "Residence permit",
    blurb: "Resident card or permit",
    icon: faIdBadge,
    numberLabel: "Permit number",
    hasBack: true,
    frontLabel: "Residence permit, front",
    backLabel: "Residence permit, back",
    why: "To confirm who owns the business."
  }
};

export const ID_ORDER = ["passport", "national_id", "drivers_licence", "residence_permit"];

// Applications sent before the global form may still carry maisha_card; they read back as a national ID card.
export const idTypeOf = (key) => ID_TYPES[key] ?? ID_TYPES.national_id;

/** Keep letters and digits only, in capitals, so a stray space or dash never causes an error. */
export const cleanIdNumber = (_key, raw) => String(raw ?? "").replace(/[^\p{L}\p{N}]/gu, "").toUpperCase().slice(0, 30);

/** The message for an implausible ID number, or "" when it is fine. Mirrors the server rule. */
export function idNumberError(_key, raw) {
  const value = String(raw ?? "").replace(/[\s\-./\\·]/g, "").toUpperCase();
  if (!value) return "Enter your ID number";
  return /^[\p{L}\p{N}]{4,30}$/u.test(value) ? "" : "Enter the number exactly as printed on the document (4 to 30 letters or digits; dots, dashes and spaces are fine)";
}
