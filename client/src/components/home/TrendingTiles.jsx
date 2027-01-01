import { useState } from "react";
import { Link } from "react-router-dom";
import { t } from "../../i18n/index.js";
import HScroller from "../cards/HScroller.jsx";
import styles from "./TrendingTiles.module.css";
import { TILES } from "../../data/trendingTiles.js";

// The photo, or the drawing when there is no photo or its address stops working.
function Picture({ tile }) {
  const [failed, setFailed] = useState(false);
  const src = tile.photo && !failed ? tile.photo : `/trending/${tile.image}`;
  return <img src={src} alt="" width="160" height="160" decoding="async" draggable="false" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

// The category's page when the site has that category; a search for it when it does not, never "Page not found".
export const tileHref = (tile, categories) =>
  !categories || categories.some((c) => c.id === tile.id) ? `/c/${tile.id}` : `/search?q=${encodeURIComponent(t(tile.label))}`;

export default function TrendingTiles({ categories }) {
  return (
    <section className={styles.section} aria-labelledby="home-trending-title">
      <h2 id="home-trending-title" className={styles.heading}>
        {t("home.trending")}
      </h2>
      <HScroller className={styles.scroller} sideArrows leftLabel={t("home.trendingPrev")} rightLabel={t("home.trendingNext")}>
        {TILES.map((tile) => (
          <Link key={tile.id} to={tileHref(tile, categories)} className={styles.tile} data-tile="" draggable="false">
            <span className={styles.art}>
              <Picture tile={tile} />
            </span>
            <span className={styles.name}>{t(tile.label)}</span>
          </Link>
        ))}
      </HScroller>
    </section>
  );
}
