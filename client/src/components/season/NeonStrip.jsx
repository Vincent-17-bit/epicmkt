import { useMediaQuery } from "../../hooks/useMediaQuery.js";
import { useSeason } from "../../api/seasons.js";
import { BuntingStrip, ElectricStrip, LanternStrip, NeonGlitter } from "./strips.jsx";
import styles from "./Season.module.css";

/** The light strip across the top of every page while a season is live. Each season has its own: glitter lights, a flash ticker, lanterns or bunting. */
export default function NeonStrip() {
  const season = useSeason();
  const still = useMediaQuery("(prefers-reduced-motion: reduce)");
  if (!season) return null;
  return (
    <div className={styles.neon} data-season={season.theme} aria-hidden="true" data-testid="neon-strip">
      {season.theme === "blackfriday" ? <ElectricStrip season={season} /> : season.theme === "ramadhan" ? <LanternStrip /> : season.theme === "easter" ? <BuntingStrip /> : <NeonGlitter still={still} />}
    </div>
  );
}
