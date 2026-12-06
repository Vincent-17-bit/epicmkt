import { useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBolt, faEgg, faMoon, faTree } from "@fortawesome/free-solid-svg-icons";
import { t } from "../../i18n/index.js";
import { daysLeftOf, useSeason, useToday } from "../../api/seasons.js";
import { seeded } from "./rand.js";
import styles from "./Ambient.module.css";

const ICON = { christmas: faTree, ramadhan: faMoon, easter: faEgg, blackfriday: faBolt };
const COUNT = { christmas: 30, ramadhan: 26, easter: 20, blackfriday: 16 };
const COLOURS = ["var(--neon-1)", "var(--neon-2)", "var(--neon-3)", "var(--neon-4)"];

function makeParticles(theme) {
  const r = seeded(theme.length * 977);
  return Array.from({ length: COUNT[theme] ?? 0 }, (_, i) => ({
    left: `${(r() * 100).toFixed(1)}%`,
    top: `${(theme === "ramadhan" || theme === "blackfriday" ? 6 + r() * 88 : -6).toFixed(1)}%`,
    size: `${(theme === "christmas" ? 3 + r() * 5 : theme === "easter" ? 5 + r() * 4 : 5 + r() * 8).toFixed(1)}px`,
    d: `${(-r() * 24).toFixed(1)}s`,
    t: `${(theme === "ramadhan" || theme === "blackfriday" ? 1.6 + r() * 3 : 14 + r() * 14).toFixed(1)}s`,
    x: `${(r() * 80 - 40).toFixed(0)}px`,
    c: COLOURS[i % 4],
    gold: theme === "christmas" && i % 5 === 0,
  }));
}

/**
 * What keeps the season in sight while someone scrolls the products: a glowing light line under the header, light tubes down both edges,
 * snow, stars, confetti or flashes drifting across the page, and a small chip that jumps to the season picks. Nothing here can be tapped except the chip.
 */
export default function SeasonAmbient() {
  const season = useSeason();
  const { pathname } = useLocation();
  useToday();
  const theme = season?.theme;
  const particles = useMemo(() => (theme ? makeParticles(theme) : []), [theme]);
  if (!season) return null;
  const days = daysLeftOf(season.endsOn);
  const left = days <= 1 ? t("season.lastDay") : `${days} ${t("season.days")}`;
  const onItem = /^\/b\/[^/]+\/i\//.test(pathname);
  return (
    <>
      <div className={styles.ambient} data-season={theme} aria-hidden="true" data-testid="season-ambient">
        <i className={styles.rail} />
        <i className={styles.edgeL} />
        <i className={styles.edgeR} />
        {particles.map((p, i) => (
          <i key={i} className={styles.p} data-gold={p.gold || undefined} style={{ left: p.left, top: p.top, width: p.size, height: p.size, "--d": p.d, "--t": p.t, "--x": p.x, "--c": p.c }} />
        ))}
        {theme === "ramadhan" && <i className={styles.shoot} />}
      </div>
      {!onItem && (
        <Link className={styles.chip} data-season={theme} to={{ pathname: "/", hash: "#season-band-title" }} data-testid="season-chip">
          <FontAwesomeIcon icon={ICON[theme] ?? faTree} className={styles.chipIcon} />
          <span className={styles.chipName}>{season.name}</span>
          <span className={styles.chipDays}>{left}</span>
        </Link>
      )}
    </>
  );
}
