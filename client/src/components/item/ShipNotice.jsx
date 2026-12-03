import { ItemNotices } from "@epicmkt/ui";
import { countryName, shipQuote } from "@epicmkt/shared";
import { t } from "../../i18n/index.js";
import { useBuyerCountry } from "../../stores/country.js";
import CountrySelect from "../CountrySelect.jsx";
import styles from "./ShipNotice.module.css";

const fill = (key, values) => Object.entries(values).reduce((text, [k, v]) => text.replace(`{${k}}`, v), t(key));

/** The short line the Saved drawer shows for a shop and a country. */
export function shipText(quote) {
  if (quote.kind === "blocked") return fill("ship.blocked", { country: quote.name });
  if (quote.kind === "unserved") return fill("ship.unserved", { country: quote.name });
  if (quote.kind === "overseas") return fill("ship.to", { country: quote.name });
  return null;
}

/** One note for the item page, in the same card as the seller's notes: the tone says how much it matters (info, check before buying, warning). */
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

/** Sits right under the seller's notes on the item page. Nothing at all when the shop does not ship overseas and the item has no rule. */
export default function ShipNotice({ ctx }) {
  const { country } = useBuyerCountry();
  if (!ctx?.seller) return null;
  const quote = shipQuote({ shop: ctx.seller, item: ctx.item, country });
  const notice = shipNotice(quote);
  if (!notice) return null;
  return (
    <div className={styles.wrap} data-state={quote.kind}>
      <ItemNotices notices={[notice]} />
      {(quote.info.ships || quote.kind !== "local") && <CountrySelect className={styles.picker} labelClassName={styles.label} selectClassName={styles.select} />}
    </div>
  );
}
