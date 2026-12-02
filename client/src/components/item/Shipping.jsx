import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBan, faCircleCheck, faEarthAfrica } from "@fortawesome/free-solid-svg-icons";
import { shipQuote, showsOverseasChip } from "@epicmkt/shared";
import { t } from "../../i18n/index.js";
import { useBuyerCountry } from "../../stores/country.js";
import CountrySelect from "../CountrySelect.jsx";
import styles from "./Shipping.module.css";

const fill = (key, values) => Object.entries(values).reduce((text, [k, v]) => text.replace(`{${k}}`, v), t(key));

/** The one overseas line for a shop and an item. The item page and the Saved drawer both call this, so they always say the same thing. */
export function shipText(quote) {
  if (quote.kind === "blocked") return fill("ship.blocked", { country: quote.name });
  if (quote.kind === "unserved") return fill("ship.unserved", { country: quote.name });
  if (quote.kind === "overseas") return fill("ship.to", { country: quote.name });
  return null;
}

/** Nothing at all unless the shop ships overseas (or the item is marked Kenya only in a shop that does). */
export default function Shipping({ ctx }) {
  const seller = ctx?.seller;
  const item = ctx?.item;
  const { country } = useBuyerCountry();
  if (!seller) return null;
  const quote = shipQuote({ shop: seller, item, country });
  if (!quote.info.ships) return null;
  const chip = showsOverseasChip(seller, item);
  const text = shipText(quote);
  const bad = quote.kind === "blocked" || quote.kind === "unserved";
  return (
    <section className={styles.root} aria-label={t("ship.heading")} data-state={quote.kind}>
      <p className={styles.line}>
        <FontAwesomeIcon icon={chip ? faEarthAfrica : faBan} className={styles.icon} aria-hidden="true" />
        <strong>{chip ? t("ship.chip") : t("ship.kenyaOnly")}</strong>
      </p>
      {text && (
        <p className={styles.reach} data-bad={bad ? "" : undefined} role="status">
          <FontAwesomeIcon icon={bad ? faBan : faCircleCheck} className={styles.icon} aria-hidden="true" />
          <span>{text}</span>
        </p>
      )}
      {bad && <p className={styles.sub}>{t("ship.messageStill")}</p>}
      {quote.kind === "overseas" && quote.info.note && <p className={styles.sub}>{quote.info.note}</p>}
      <CountrySelect className={styles.picker} labelClassName={styles.label} selectClassName={styles.select} />
    </section>
  );
}
