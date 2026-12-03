import { countryName } from "@epicmkt/shared";
import { t } from "../../i18n/index.js";

const fill = (key, values) => Object.entries(values).reduce((text, [k, v]) => text.replace(`{${k}}`, v), t(key));

/** The short line the Saved drawer shows for a shop and a country. */
export function shipText(quote) {
  if (quote.kind === "blocked") return fill("ship.blocked", { country: quote.name });
  if (quote.kind === "unserved") return fill("ship.unserved", { country: quote.name });
  if (quote.kind === "overseas") return fill("ship.to", { country: quote.name });
  return null;
}

/** The tone and title of the one line shown for a shop, an item and a country. Used by the item page badge. */
export function shipNotice(quote) {
  const { info, rule, name, kind } = quote;
  const list = info.countries.map(countryName).join(", ");
  if (kind === "blocked") return { tone: "warning", title: fill("ship.blocked", { country: name }), text: t("ship.blockedText") };
  if (kind === "unserved") return info.ships || rule.localOnly || rule.blocked.length ? { tone: "caution", title: fill("ship.unserved", { country: name }), text: t("ship.unservedText") } : null;
  if (rule.localOnly) return { tone: "caution", title: t("ship.kenyaOnlyTitle"), text: t("ship.kenyaOnlyText") };
  if (!info.ships) return null;
  if (kind === "overseas") return { tone: "info", title: fill("ship.to", { country: name }), text: info.note || t("ship.overseasText") };
  return { tone: "info", title: t("ship.chip"), text: fill(kind === "unknown" ? "ship.listAsk" : "ship.listText", { countries: list }) };
}
