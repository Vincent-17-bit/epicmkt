import { Link } from "react-router-dom";
import { Container } from "@epicmkt/ui";
import { t } from "../../i18n/index.js";
import { daysLeftOf, useSeason } from "../../api/seasons.js";
import styles from "./Season.module.css";

/** The slim season ribbon under the header and the home band that opens the season. Both vanish with the season. */
export function SeasonRibbon() {
  const season = useSeason();
  if (!season) return null;
  const days = daysLeftOf(season.endsOn);
  return (
    <div className={styles.ribbonBar} data-season={season.theme} data-testid="season-ribbon">
      <Container className={styles.ribbonInner}>
        <span>{season.name} {t("season.on")}</span>
        <span className={styles.ribbonEnd}>{days <= 1 ? t("season.lastDay") : `${t("season.endsIn")} ${days} ${t("season.days")}`}</span>
      </Container>
    </div>
  );
}

export default function SeasonBand() {
  const season = useSeason();
  if (!season) return null;
  const days = daysLeftOf(season.endsOn);
  return (
    <Container>
      <section className={styles.band} data-season={season.theme} aria-labelledby="season-band-title" data-testid="season-band">
        <div className={styles.bandText}>
          <p className={styles.kicker}>{season.name}</p>
          <h2 id="season-band-title" className={styles.bandTitle}>{season.headline}</h2>
          {season.subline ? <p className={styles.bandLead}>{season.subline}</p> : null}
          <div className={styles.bandActions}>
            <a className={styles.bandPrimary} href="#season-picks-title">{t("season.shop")}</a>
            <Link className={styles.bandGhost} to="/flash-sales">{t("season.flash")}</Link>
          </div>
        </div>
        <div className={styles.baubles} aria-label={days <= 1 ? t("season.lastDay") : `${days} ${t("season.days")}`}>
          <span className={styles.baubleBig}><b>{days}</b><small>{days === 1 ? "day" : t("season.days")}</small></span>
        </div>
      </section>
    </Container>
  );
}
