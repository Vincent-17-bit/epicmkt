import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBan, faEarthAfrica, faLocationDot } from "@fortawesome/free-solid-svg-icons";
import { shipQuote } from "@epicmkt/shared";
import { t } from "../../i18n/index.js";
import { useBuyerCountry } from "../../stores/country.js";
import CountrySelect from "../CountrySelect.jsx";
import { shipNotice } from "./ShipNotice.jsx";
import styles from "./ShipBadge.module.css";

const ICON = { info: faEarthAfrica, caution: faLocationDot, warning: faBan };

/** A slim line under the price: where this item can go, in one pill coloured by how much it matters, and the buyer's country beside it. */
export default function ShipBadge({ ctx }) {
  const { country } = useBuyerCountry();
  if (!ctx?.seller) return null;
  const quote = shipQuote({ shop: ctx.seller, item: ctx.item, country });
  const n = shipNotice(quote);
  if (!n) return null;
  const bad = quote.kind === "blocked" || quote.kind === "unserved";
  return (
    <div className={styles.row} data-testid="ship-badge">
      <p className={styles.pill} data-tone={n.tone}>
        <FontAwesomeIcon icon={ICON[n.tone]} aria-hidden="true" />
        <span>{n.title}</span>
      </p>
      {(quote.info.ships || quote.kind !== "local") && <CountrySelect className={styles.picker} labelClassName={styles.label} selectClassName={styles.select} />}
      {bad && <p className={styles.sub}>{t("ship.messageStill")}</p>}
      {quote.kind === "overseas" && quote.info.note && <p className={styles.sub}>{quote.info.note}</p>}
    </div>
  );
}
