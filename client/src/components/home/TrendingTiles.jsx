import { Link } from "react-router-dom";
import { t } from "../../i18n/index.js";
import HScroller from "../cards/HScroller.jsx";
import styles from "./TrendingTiles.module.css";

// A fixed, hand-picked row: never empty, and never whatever happens to be searched or stocked that day.
// To change it, edit this list. `id` is the category the tile opens; the picture is public/trending/<image>.
export const TILES = [
  { id: "phones-accessories", label: "home.trend.phones", image: "phones.svg" },
  { id: "electronics-computers", label: "home.trend.computers", image: "computers.svg" },
  { id: "auto-spare-parts", label: "home.trend.motors", image: "motors.svg" },
  { id: "fashion-boutiques", label: "home.trend.fashion", image: "fashion.svg" },
  { id: "furniture-carpentry", label: "home.trend.furniture", image: "furniture.svg" },
  { id: "electronics-appliances", label: "home.trend.appliances", image: "appliances.svg" },
  { id: "cosmetics-beauty-products", label: "home.trend.beauty", image: "beauty.svg" }
];

export default function TrendingTiles() {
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
      >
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
