import { Link } from "react-router-dom";
import { t } from "../../i18n/index.js";
import HScroller from "../cards/HScroller.jsx";
import styles from "./TrendingTiles.module.css";
import { TILES } from "../../data/trendingTiles.js";

export default function TrendingTiles() {
  return (
    <section className={styles.section} aria-labelledby="home-trending-title">
      <h2 id="home-trending-title" className={styles.heading}>
        {t("home.trending")}
      </h2>
      <HScroller className={styles.scroller} sideArrows leftLabel={t("home.trendingPrev")} rightLabel={t("home.trendingNext")}>
        {TILES.map((tile) => (
          <Link key={tile.id} to={`/c/${tile.id}`} className={styles.tile} data-tile="" draggable="false">
            <span className={styles.art}>
              <img src={`/trending/${tile.image}`} alt="" width="160" height="160" decoding="async" draggable="false" />
            </span>
            <span className={styles.name}>{t(tile.label)}</span>
          </Link>
        ))}
      </HScroller>
    </section>
  );
}
