import { countryName } from "@epicmkt/shared";
import { t } from "../../i18n/index.js";

const SHOWN = 4;
const fill = (key, values) => Object.entries(values).reduce((text, [k, v]) => text.replace(`{${k}}`, v), t(key));

export const countryList = (codes) => {
  const list = codes.map(countryName);
  return list.length > SHOWN ? `${list.slice(0, SHOWN).join(", ")} +${list.length - SHOWN}` : list.join(", ");
};

/** "Uganda only": the shop's own country, from the shop (Kenya when the shop has none). */
export const homeOnly = (summary, key = "ship.kenyaOnly") => fill(key, { country: countryName(summary.home) || summary.home || "" });

export function shipPills(summary) {
  if (summary.localOnly) return [{ tone: "caution", text: homeOnly(summary, "ship.kenyaOnlyTitle") }];
  const out = [];
  if (summary.allowed.length) out.push({ tone: "info", text: fill("ship.to", { country: countryList(summary.allowed) }) });
  if (summary.blocked.length) out.push({ tone: "warning", text: fill("ship.blocked", { country: countryList(summary.blocked) }) });
  return out;
}
