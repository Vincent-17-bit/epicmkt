// Shared by the Content page and its demo API: texts for errors, and the small rules both sides apply.

export const CONTENT_ERROR_TEXT = {
  forbidden: "Only the owner can edit content.",
  reason_required: "Write a reason of at least 5 characters. It goes in the audit log.",
  no_change: "Nothing changed from the latest version. Edit the text first.",
  unknown_locale: "That language is not enabled for content.",
  bad_region: "A region is a two-letter country code in capitals, such as KE, or empty for everywhere.",
  bad_key: "Choose Terms or Privacy.",
  bad_key_points: "Key points are up to 10 short lines.",
  too_short: "The title or text is too short.",
  link_needs_both: "A link needs both an address and a label, or neither.",
  not_found: "That item no longer exists. Reload the page.",
  mixed_or_missing: "The list changed while you were editing. Reload the page.",
  "invalid_support:phone": "The phone number must be international, starting with + and the country code, for example +254700000000.",
  "invalid_support:whatsapp": "The WhatsApp number must be international, starting with + and the country code.",
  "invalid_support:email": "That email address is not valid.",
  "invalid_support:hours": "The opening hours text is too long (200 characters at most).",
  "invalid_support:channels": "Add at most 10 contact channels.",
  "invalid_support:channel_kind": "Choose a type for each channel.",
  "invalid_support:channel_value": "A channel value does not match its type (phones start with +, links start with https://).",
  "invalid_support:channel_label": "A channel label is too long (60 characters at most).",
  "invalid_support:time_zone": "Choose a time zone for the opening hours.",
  "invalid_support:hours_days": "Each opening-hours row needs at least one day and an opening time before its closing time.",
};
export const contentErrorText = (code, fallback = "We could not save that. Try again.") => CONTENT_ERROR_TEXT[code] ?? fallback;

export const MIN_REASON = 5;
export const reasonOk = (reason) => String(reason ?? "").trim().length >= MIN_REASON;

// Days as the database stores them: 0 = Sunday ... 6 = Saturday (the same numbering as JavaScript's Date#getDay).
export const WEEKDAYS = [["1", "Mon"], ["2", "Tue"], ["3", "Wed"], ["4", "Thu"], ["5", "Fri"], ["6", "Sat"], ["0", "Sun"]];

export const CHANNEL_KINDS = [["phone", "Phone"], ["whatsapp", "WhatsApp"], ["sms", "SMS"], ["email", "Email"], ["telegram", "Telegram"], ["link", "Link"]];

export const linesToList = (text) => String(text ?? "").split("\n").map((line) => line.trim()).filter(Boolean);
export const listToLines = (list) => (Array.isArray(list) ? list.join("\n") : "");

/** Time zone names for the opening-hours picker: the browser's full list, with UTC always present. */
export function timeZoneNames() {
  try {
    const names = Intl.supportedValuesOf("timeZone");
    return names.includes("UTC") ? names : ["UTC", ...names];
  } catch {
    return ["UTC"];
  }
}
