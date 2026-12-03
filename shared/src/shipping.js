export const HOME_COUNTRY = "KE";
export const SHIPPING_LIMITS = { countriesMax: 60, noteMax: 200 };

export const COUNTRIES = [
  ["KE", "Kenya"], ["TZ", "Tanzania"], ["UG", "Uganda"], ["RW", "Rwanda"], ["BI", "Burundi"], ["SS", "South Sudan"], ["ET", "Ethiopia"], ["SO", "Somalia"],
  ["ZA", "South Africa"], ["NG", "Nigeria"], ["GH", "Ghana"], ["EG", "Egypt"], ["MA", "Morocco"], ["ZM", "Zambia"], ["ZW", "Zimbabwe"], ["MZ", "Mozambique"],
  ["AE", "United Arab Emirates"], ["QA", "Qatar"], ["SA", "Saudi Arabia"], ["OM", "Oman"], ["KW", "Kuwait"], ["BH", "Bahrain"],
  ["IN", "India"], ["PK", "Pakistan"], ["BD", "Bangladesh"], ["LK", "Sri Lanka"], ["CN", "China"], ["JP", "Japan"], ["KR", "South Korea"], ["SG", "Singapore"], ["MY", "Malaysia"], ["ID", "Indonesia"], ["TH", "Thailand"], ["PH", "Philippines"], ["AU", "Australia"], ["NZ", "New Zealand"],
  ["GB", "United Kingdom"], ["IE", "Ireland"], ["DE", "Germany"], ["FR", "France"], ["IT", "Italy"], ["ES", "Spain"], ["NL", "Netherlands"], ["BE", "Belgium"], ["CH", "Switzerland"], ["SE", "Sweden"], ["NO", "Norway"], ["DK", "Denmark"], ["PL", "Poland"], ["TR", "Turkey"],
  ["US", "United States"], ["CA", "Canada"], ["MX", "Mexico"], ["BR", "Brazil"], ["AR", "Argentina"], ["CL", "Chile"], ["CO", "Colombia"]
].map(([code, name]) => ({ code, name }));

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

export const countryName = (code) => BY_CODE.get(String(code ?? "").toUpperCase())?.name ?? "";

const cleanCodes = (list, { drop = [] } = {}) => {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const code = String(raw ?? "").trim().toUpperCase();
    if (BY_CODE.has(code) && !drop.includes(code) && !out.includes(code)) out.push(code);
  }
  return out.slice(0, SHIPPING_LIMITS.countriesMax);
};

export const cleanCountries = (list) => cleanCodes(list, { drop: [HOME_COUNTRY] });

/** What a shop says about overseas shipping. Nothing is shown unless it ships and names at least one country. */
export function overseasInfo(business) {
  const raw = business && typeof business === "object" ? business.overseas ?? business.delivery?.overseas : null;
  const o = raw && typeof raw === "object" ? raw : null;
  const countries = cleanCountries(o?.countries);
  const ships = o?.ships === true && countries.length > 0;
  const note = typeof o?.note === "string" ? o.note.trim().slice(0, SHIPPING_LIMITS.noteMax) : "";
  return ships ? { ships: true, countries, note } : { ships: false, countries: [], note: "" };
}

/** What an item allows: Kenya only, or a list of countries it must not go to. An item set to pickup only is never posted abroad. */
export function itemShipping(item) {
  const src = item && typeof item === "object" ? item : {};
  const pickupOnly = (src.delivery?.mode ?? src.deliveryOverride?.mode) === "none";
  const localOnly = (src.local_only ?? src.localOnly) === true || pickupOnly;
  const blocked = cleanCountries(src.blocked_countries ?? src.blockedCountries);
  return { localOnly, blocked };
}

export function checkShipping(input) {
  const errors = [];
  const src = input && typeof input === "object" ? input : {};
  if (src.countries != null && !Array.isArray(src.countries)) errors.push("invalid_countries");
  else if (cleanCountries(src.countries).length !== (src.countries ?? []).filter((c) => String(c ?? "").trim().toUpperCase() !== HOME_COUNTRY).length) errors.push("invalid_countries");
  if (src.ships === true && cleanCountries(src.countries).length === 0) errors.push("countries_required");
  if (src.note != null && (typeof src.note !== "string" || src.note.length > SHIPPING_LIMITS.noteMax)) errors.push("invalid_note");
  return errors;
}

export function checkItemShipping(input) {
  const src = input && typeof input === "object" ? input : {};
  const errors = [];
  if (src.localOnly != null && typeof src.localOnly !== "boolean") errors.push("invalid_local_only");
  const blocked = src.blocked ?? [];
  if (!Array.isArray(blocked) || cleanCountries(blocked).length !== blocked.filter((c) => String(c ?? "").trim().toUpperCase() !== HOME_COUNTRY).length) errors.push("invalid_countries");
  return errors;
}

/**
 * What the seller has set for one item, as the buyer reads it: countries it ships to (the shop's list minus the item's exclusions),
 * countries it must not go to, or Kenya only. No buyer country is involved.
 */
export function shipSummary({ shop, item = null }) {
  const info = overseasInfo(shop);
  const rule = itemShipping(item);
  if (rule.localOnly) return { localOnly: true, allowed: [], blocked: [], note: "" };
  return { localOnly: false, allowed: info.countries.filter((c) => !rule.blocked.includes(c)), blocked: rule.blocked, note: info.note };
}
