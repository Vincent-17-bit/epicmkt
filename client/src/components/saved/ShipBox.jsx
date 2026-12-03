import { shipQuote } from "@epicmkt/shared";
import { t } from "../../i18n/index.js";
import { useBuyerCountry } from "../../stores/country.js";
import CountrySelect from "../CountrySelect.jsx";
import { shipText } from "../item/ShipNotice.jsx";
import styles from "./ShopGroup.module.css";

const fill = (key, values) => Object.entries(values).reduce((text, [k, v]) => text.replace(`{${k}}`, v), t(key));

// The shop box's overseas line. Nothing unless the shop ships overseas. Names the saved items that cannot go to the buyer's country.
export default function ShipBox({ shop, items }) {
  const { country } = useBuyerCountry();
  const quotes = items.map((item) => ({ item, quote: shipQuote({ shop, item, country }) }));
  const shop0 = shipQuote({ shop, country });
  if (!shop0.info.ships) return null;
  const blocked = quotes.filter((q) => q.quote.kind === "blocked");
  const text = shipText(shop0);
  return (
    <div className={styles.delivery} data-testid="saved-ship">
      <p className={styles.deliveryLine}>{t("ship.chip")}</p>
      {text && blocked.length < items.length && <p className={styles.note}>{text}</p>}
      {blocked.map(({ item }) => <p key={item.key} className={styles.note}>{`${fill("ship.blocked", { country: shop0.name })}: ${item.name}`}</p>)}
      {shop0.kind === "unserved" && <p className={styles.note}>{t("ship.messageStill")}</p>}
      <CountrySelect className={styles.choice} labelClassName={styles.choiceLegend} selectClassName={styles.select} />
    </div>
  );
}
