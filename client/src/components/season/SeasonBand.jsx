import { Link } from "react-router-dom";
import { Container } from "@epicmkt/ui";
import { t } from "../../i18n/index.js";
import { daysLeftOf, useSeason, useToday } from "../../api/seasons.js";
import styles from "./Season.module.css";

/** The slim season ribbon under the header and the home band that opens the season. Both vanish with the season. */
export function SeasonRibbon() {
  const season = useSeason();
  useToday();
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

function Badge({ theme, days }) {
  const label = (
    <>
      <b>{days}</b>
      <small>{days === 1 ? "day" : t("season.days")}</small>
    </>
  );
  if (theme === "ramadhan")
    return (
      <span className={styles.badgeArt}>
        <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
          <path d="M62 6A44 44 0 1 0 62 94A52 52 0 0 1 62 6Z" fill="var(--season-a)" />
          <path d="M80 30l3.5 8.5 9 .8-6.9 6 2.2 8.9-7.8-5-7.8 5 2.2-8.9-6.9-6 9-.8z" fill="var(--season-b)" />
        </svg>
        <span>{label}</span>
      </span>
    );
  if (theme === "easter") return <span className={styles.egg}>{label}</span>;
  return <span className={styles.baubleBig}>{label}</span>;
}

export default function SeasonBand() {
  const season = useSeason();
  useToday();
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
          <Badge theme={season.theme} days={days} />
        </div>
      </section>
    </Container>
  );
}
