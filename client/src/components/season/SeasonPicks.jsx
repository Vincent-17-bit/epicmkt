import { Link } from "react-router-dom";
import { Container } from "@epicmkt/ui";
import { t } from "../../i18n/index.js";
import { useSeason, useSeasonPicks } from "../../api/seasons.js";
import ProductTile from "../cards/ProductTile.jsx";
import GiftStrip from "./GiftStrip.jsx";
import styles from "./Season.module.css";

/** Products the shops tied to the live season, each with its free gift. `businessId` narrows it to one shop; nothing shows when nothing is tied. */
export default function SeasonPicks({ businessId = null, heading = null, wrap = true }) {
  const season = useSeason();
  const all = useSeasonPicks(Boolean(season));
  const picks = businessId ? all.filter((p) => (p.item.business?.id ?? p.item.businessId) === businessId) : all;
  if (!season || picks.length === 0) return null;
  const list = (
    <section className={styles.picks} data-season={season.theme} aria-labelledby="season-picks-title">
      <div className={styles.picksHead}>
        <h2 id="season-picks-title" className={styles.picksTitle}>{heading ?? `${season.name} ${t("season.picks")}`}</h2>
        <span className={styles.picksNote}>{t("season.picksNote")}</span>
      </div>
      <ul className={styles.picksGrid}>
        {picks.map(({ item, giftTitle, giftNote }) => (
          <li key={item.id} className={styles.pick}>
            <span className={styles.ribbon}>{season.name.split(" ")[0]}</span>
            <ProductTile item={item} />
            <GiftStrip giftTitle={giftTitle} giftNote={giftNote} />
          </li>
        ))}
      </ul>
    </section>
  );
  return wrap ? <Container>{list}</Container> : list;
}
