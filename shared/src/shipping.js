/** The country a shop is assumed to be in when nothing says otherwise: every shop listed before shops could be anywhere is a Kenyan one. */
export const HOME_COUNTRY = "KE";
export const SHIPPING_LIMITS = { countriesMax: 250, noteMax: 200 };

// Every country and territory with an ISO 3166-1 alpha-2 code, so a shop anywhere can ship anywhere.
const ISO_CODES = "AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CD CF CG CH CI CK CL CM CN CO CR CU CV CW CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW".split(" ");

let names = null;
const displayName = (code) => {
  try {
    names ??= new Intl.DisplayNames(["en"], { type: "region" });
    const n = names.of(code);
    return n && n !== code ? n : code;
  } catch {
    return code;
  }
};

export const COUNTRIES = ISO_CODES.map((code) => ({ code, name: displayName(code) })).sort((a, b) => a.name.localeCompare(b.name));

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

/** The country a shop is in, as ISO 3166-1 alpha-2: its own country when it has one (business.country, delivery.country or the seller's own `home`), else Kenya. */
export function homeCountryOf(shop) {
  const s = shop && typeof shop === "object" ? shop : {};
  for (const raw of [s.country, s.home, s.delivery?.country, s.overseas?.home]) {
    const code = String(raw ?? "").trim().toUpperCase();
    if (BY_CODE.has(code)) return code;
  }
  return HOME_COUNTRY;
}

export const countryName = (code) => BY_CODE.get(String(code ?? "").toUpperCase())?.name ?? "";

const cleanCodes = (list, { drop = [] } = {}) => {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const code = String(raw ?? "").trim().toUpperCase();
    if (BY_CODE.has(code) && !drop.includes(code) && !out.includes(code)) out.push(code);
  }
  return out.slice(0, SHIPPING_LIMITS.countriesMax);
};

/** The valid country codes of a list, once each, without the shop's own country (a shop ships "overseas" only to other countries). */
export const cleanCountries = (list, home = HOME_COUNTRY) => cleanCodes(list, { drop: [String(home).toUpperCase()] });

/** What a shop says about overseas shipping. Nothing is shown unless it ships and names at least one country. */
export function overseasInfo(business) {
  const raw = business && typeof business === "object" ? business.overseas ?? business.delivery?.overseas : null;
  const o = raw && typeof raw === "object" ? raw : null;
  const home = homeCountryOf(business);
  const countries = cleanCountries(o?.countries, home);
  const ships = o?.ships === true && countries.length > 0;
  const note = typeof o?.note === "string" ? o.note.trim().slice(0, SHIPPING_LIMITS.noteMax) : "";
  return ships ? { ships: true, countries, note, home } : { ships: false, countries: [], note: "", home };
}

/** What an item allows: its own country only, or a list of countries it must not go to. An item set to pickup only is never posted abroad. */
export function itemShipping(item, home = HOME_COUNTRY) {
  const src = item && typeof item === "object" ? item : {};
  const pickupOnly = (src.delivery?.mode ?? src.deliveryOverride?.mode) === "none";
  const localOnly = (src.local_only ?? src.localOnly) === true || pickupOnly;
  const blocked = cleanCountries(src.blocked_countries ?? src.blockedCountries, home);
  return { localOnly, blocked };
}

export function checkShipping(input, home = homeCountryOf(input)) {
  const errors = [];
  const src = input && typeof input === "object" ? input : {};
  if (src.countries != null && !Array.isArray(src.countries)) errors.push("invalid_countries");
  else if (cleanCountries(src.countries, home).length !== (src.countries ?? []).filter((c) => String(c ?? "").trim().toUpperCase() !== home).length) errors.push("invalid_countries");
  if (src.ships === true && cleanCountries(src.countries, home).length === 0) errors.push("countries_required");
  if (src.note != null && (typeof src.note !== "string" || src.note.length > SHIPPING_LIMITS.noteMax)) errors.push("invalid_note");
  return errors;
}

export function checkItemShipping(input, home = HOME_COUNTRY) {
  const src = input && typeof input === "object" ? input : {};
  const errors = [];
  if (src.localOnly != null && typeof src.localOnly !== "boolean") errors.push("invalid_local_only");
  const blocked = src.blocked ?? [];
  if (!Array.isArray(blocked) || cleanCountries(blocked, home).length !== blocked.filter((c) => String(c ?? "").trim().toUpperCase() !== home).length) errors.push("invalid_countries");
  return errors;
}

/**
 * What the seller has set for one item, as the buyer reads it: countries it ships to (the shop's list minus the item's exclusions),
 * countries it must not go to, or only the shop's own country (`home`). No buyer country is involved.
 */
export function shipSummary({ shop, item = null }) {
  const info = overseasInfo(shop);
  const rule = itemShipping(item, info.home);
  if (rule.localOnly) return { localOnly: true, home: info.home, allowed: [], blocked: [], note: "" };
  return { localOnly: false, home: info.home, allowed: info.countries.filter((c) => !rule.blocked.includes(c)), blocked: rule.blocked, note: info.note };
}
