import { useState } from "react";
import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowUp, faBolt, faMagnifyingGlass, faStore, faTags } from "@fortawesome/free-solid-svg-icons";
import { resizeImageUrl } from "@epicmkt/shared";
import { Skeleton } from "@epicmkt/ui";
import { trendLabel, trendPath, useTrending } from "../../hooks/useTrending.js";
import { categoryIcon } from "../../lib/categoryIcons.js";
import { t } from "../../i18n/index.js";
import HScroller from "../cards/HScroller.jsx";
import styles from "./TrendingTiles.module.css";

// Every name starts with a capital; the rest stays as the shop wrote it ("500ml", "iPhone").
const capitalFirst = (text) => (/^[a-z][A-Z]/.test(text) ? text : text.charAt(0).toUpperCase() + text.slice(1));

const KIND_ICON = { store: faStore, category: faTags, flash: faBolt };

// A store or product opens its own page, a category its category page, anything else the search for that word.
export const tilePath = (item) =>
  item.kind === "category" && item.slug ? `/c/${encodeURIComponent(item.slug)}` : trendPath(item, `/search?q=${encodeURIComponent(item.term)}`);

function Tile({ item, place, icon }) {
  const name = capitalFirst(trendLabel(item));
  const [failed, setFailed] = useState(null);
  const showImage = item.image && failed !== item.image;
  const rising = item.rising > 0;
  return (
    // A tap is deliberately not logged as a search: the row would otherwise keep feeding its own ranking.
    <Link to={tilePath(item)} className={styles.tile} data-tile="" draggable="false" title={name}>
      <span className={styles.art}>
        {showImage ? (
          <img src={resizeImageUrl(item.image, 320)} alt="" width="160" height="160" loading={place < 4 ? "eager" : "lazy"} decoding="async" draggable="false" onError={() => setFailed(item.image)} />
        ) : (
          <FontAwesomeIcon icon={icon ?? KIND_ICON[item.kind] ?? faMagnifyingGlass} className={styles.icon} aria-hidden="true" />
        )}
        {rising && (
          <span className={styles.rising} title={t("home.trendingRising")}>
            <FontAwesomeIcon icon={faArrowUp} aria-hidden="true" />
            <span className={styles.srOnly}>{t("home.trendingRising")}</span>
          </span>
        )}
      </span>
      <span className={styles.name}>{name}</span>
    </Link>
  );
}

/** Home page: what shoppers are searching for right now, as a row of picture tiles. Refreshes by itself; hidden when there is nothing. */
export default function TrendingTiles({ categories }) {
  const { query, list, alsoRising } = useTrending();
  const entries = [...list, ...alsoRising];
  const loading = query.isPending;
  if (!loading && entries.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="home-trending-title">
      <HScroller
        className={styles.scroller}
        header={
          <h2 id="home-trending-title" className={styles.heading}>
            {t("home.trending")}
          </h2>
        }
        leftLabel={t("home.trendingPrev")}
        rightLabel={t("home.trendingNext")}
        busy={loading}
      >
        {loading
          ? Array.from({ length: 8 }, (_, i) => (
              <span key={i} className={styles.tile} aria-hidden="true">
                <Skeleton className={styles.art} height="auto" />
                <Skeleton className={styles.nameSkeleton} width="70%" height="0.8rem" />
              </span>
            ))
          : entries.map((item, index) => {
              const category = item.kind === "category" ? categories?.find((c) => c.id === item.slug) : null;
              return <Tile key={`${item.kind ?? "product"}:${item.term}`} item={item} place={index} icon={category ? categoryIcon(category.icon) : undefined} />;
            })}
      </HScroller>
    </section>
  );
}
