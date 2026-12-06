import { useId } from "react";
import { useMediaQuery } from "../../hooks/useMediaQuery.js";
import { useSeason } from "../../api/seasons.js";
import styles from "./Season.module.css";

const WAVE = "M-20 18 C 120 4, 220 32, 360 18 S 600 4, 740 18 S 980 32, 1120 18 S 1360 4, 1500 18";

/** A flexible neon light along the top of every page while a season is live: a glowing tube that slowly flows through the season's colours. */
export default function NeonStrip() {
  const season = useSeason();
  const id = useId().replace(/:/g, "");
  const still = useMediaQuery("(prefers-reduced-motion: reduce)");
  if (!season) return null;
  return (
    <div className={styles.neon} data-season={season.theme} aria-hidden="true" data-testid="neon-strip">
      <svg className={styles.neonSvg} viewBox="0 0 1480 36" preserveAspectRatio="none" focusable="false">
        <defs>
          <linearGradient id={`${id}g`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="480" y2="0" spreadMethod="reflect">
            <stop offset="0" style={{ stopColor: "var(--neon-1, var(--season-a))" }} />
            <stop offset=".3" style={{ stopColor: "var(--neon-2, var(--season-b))" }} />
            <stop offset=".55" style={{ stopColor: "var(--neon-3, var(--season-c))" }} />
            <stop offset=".8" style={{ stopColor: "var(--neon-4, var(--season-d))" }} />
            <stop offset="1" style={{ stopColor: "var(--neon-1, var(--season-a))" }} />
            {!still && <animate attributeName="x1" values="0;480" dur="9s" repeatCount="indefinite" />}
            {!still && <animate attributeName="x2" values="480;960" dur="9s" repeatCount="indefinite" />}
          </linearGradient>
          <filter id={`${id}b`} x="-5%" y="-80%" width="110%" height="260%"><feGaussianBlur stdDeviation="7" /></filter>
        </defs>
        <path d={WAVE} fill="none" stroke={`url(#${id}g)`} strokeWidth="18" strokeLinecap="round" filter={`url(#${id}b)`} className={still ? undefined : styles.neonGlow} />
        <path d={WAVE} fill="none" stroke="var(--season-rail)" strokeWidth="12" strokeLinecap="round" opacity=".25" />
        <path d={WAVE} fill="none" stroke={`url(#${id}g)`} strokeWidth="9" strokeLinecap="round" className={still ? undefined : styles.neonCore} />
        <path d={WAVE} fill="none" stroke="var(--season-white)" strokeWidth="2.4" strokeLinecap="round" opacity=".7" transform="translate(0 -2)" />
      </svg>
    </div>
  );
}
