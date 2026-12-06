import { useId, useMemo } from "react";
import { t } from "../../i18n/index.js";
import { seeded } from "./rand.js";
import styles from "./Strips.module.css";

const W = 1480;
const H = 52;
const PERIOD = 370;
const wy = (x, amp = 11) => H / 2 + amp * Math.sin((2 * Math.PI * x) / PERIOD);
const wave = (dx = 0, amp = 11) => {
  let d = "";
  for (let x = -20; x <= W + 20; x += 10) d += `${d ? "L" : "M"}${x} ${wy(x + dx, amp).toFixed(1)}`;
  return d;
};
const BULB_COLOURS = ["var(--neon-1)", "var(--neon-2)", "var(--neon-3)", "var(--neon-4)"];
const pct = (n) => `${n.toFixed(2)}%`;

/** Christmas: two crossing neon tubes that flow through red, orange, white and green, a string of bulbs that chase along them, and glitter that twinkles all over the strip. */
export function NeonGlitter({ still }) {
  const id = useId().replace(/:/g, "");
  const { bulbs, sparks, dust } = useMemo(() => {
    const r = seeded(7);
    return {
      bulbs: Array.from({ length: 30 }, (_, i) => {
        const x = 24 + i * ((W - 48) / 29);
        return { left: pct((x / W) * 100), top: pct((wy(x) / H) * 100), c: BULB_COLOURS[i % 4], d: (i * 0.17).toFixed(2) };
      }),
      sparks: Array.from({ length: 46 }, () => ({ left: pct(r() * 100), top: pct(6 + r() * 88), s: (5 + r() * 9).toFixed(1), d: (r() * 6).toFixed(2), t: (1.3 + r() * 2.2).toFixed(2), gold: r() > 0.55 })),
      dust: Array.from({ length: 40 }, () => ({ left: pct(r() * 100), top: pct(r() * 100), d: (r() * 5).toFixed(2), t: (0.8 + r() * 1.8).toFixed(2) })),
    };
  }, []);
  return (
    <div className={styles.glitter}>
      <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
        <defs>
          <linearGradient id={`${id}g`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="420" y2="0" spreadMethod="reflect">
            <stop offset="0" style={{ stopColor: "var(--neon-1)" }} />
            <stop offset=".3" style={{ stopColor: "var(--neon-2)" }} />
            <stop offset=".55" style={{ stopColor: "var(--neon-3)" }} />
            <stop offset=".8" style={{ stopColor: "var(--neon-4)" }} />
            <stop offset="1" style={{ stopColor: "var(--neon-1)" }} />
            {!still && <animate attributeName="x1" values="0;420" dur="7s" repeatCount="indefinite" />}
            {!still && <animate attributeName="x2" values="420;840" dur="7s" repeatCount="indefinite" />}
          </linearGradient>
          <filter id={`${id}b`} x="-5%" y="-90%" width="110%" height="280%"><feGaussianBlur stdDeviation="6" /></filter>
        </defs>
        <path d={wave(0, 11)} fill="none" stroke={`url(#${id}g)`} strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" filter={`url(#${id}b)`} className={still ? undefined : styles.glow} />
        <path d={wave(185, 8)} fill="none" stroke={`url(#${id}g)`} strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" filter={`url(#${id}b)`} opacity=".7" className={still ? undefined : styles.glow2} />
        <path d={wave(185, 8)} fill="none" stroke={`url(#${id}g)`} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className={still ? undefined : styles.core2} />
        <path d={wave(0, 11)} fill="none" stroke={`url(#${id}g)`} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" className={still ? undefined : styles.core} />
        <path d={wave(0, 11)} fill="none" stroke="var(--season-white)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity=".75" transform="translate(0 -1.5)" />
      </svg>
      {dust.map((p, i) => <i key={`d${i}`} className={styles.dust} style={{ left: p.left, top: p.top, "--d": `${p.d}s`, "--t": `${p.t}s` }} />)}
      {bulbs.map((b, i) => <i key={`b${i}`} className={styles.bulb} style={{ left: b.left, top: b.top, "--c": b.c, "--d": `${b.d}s` }} />)}
      {sparks.map((p, i) => <i key={`s${i}`} className={styles.spark} data-gold={p.gold || undefined} style={{ left: p.left, top: p.top, width: `${p.s}px`, height: `${p.s}px`, "--d": `${p.d}s`, "--t": `${p.t}s` }} />)}
    </div>
  );
}

const Bolt = () => (
  <svg viewBox="0 0 24 32" aria-hidden="true" focusable="false" className={styles.bolt}>
    <path d="M14 0 3 18h7l-2 14 13-20h-8z" fill="currentColor" />
  </svg>
);

/** Black Friday: a scrolling flash-sale ticker with strobing bolts between the words, a hazard stripe underneath and a camera-flash pulse over everything. */
export function ElectricStrip({ season }) {
  const words = [season.name.toUpperCase(), t("season.flashTag").toUpperCase()];
  const run = Array.from({ length: 10 }, (_, i) => words[i % 2]);
  const track = run.map((w, i) => (
    <span key={i} className={styles.tick}>
      {w}
      <Bolt />
    </span>
  ));
  return (
    <div className={styles.electric}>
      <div className={styles.marquee}>
        <div className={styles.track}>
          {track}
          {track}
        </div>
      </div>
      <i className={styles.hazard} />
      <i className={styles.strobe} />
    </div>
  );
}

const Lantern = () => (
  <svg viewBox="0 0 24 38" aria-hidden="true" focusable="false">
    <path d="M12 0v6" stroke="var(--art-gold)" strokeWidth="1.2" />
    <path d="M7 9h10l-1.6-3.4H8.6z" fill="var(--art-gold)" />
    <path d="M7.5 9c-3.4 4.4-3.4 13 0 17h9c3.4-4 3.4-12.6 0-17z" fill="var(--art-lamp)" className={styles.flame} />
    <path d="M12 9v17M9.4 10c-1.2 4.4-1.2 10.6 0 15M14.6 10c1.2 4.4 1.2 10.6 0 15" stroke="var(--season-deep)" strokeWidth=".9" fill="none" opacity=".7" />
    <path d="M6.6 26h10.8l-1.2 3.2H7.8z" fill="var(--art-gold)" />
    <path d="M12 29v4" stroke="var(--art-gold)" strokeWidth="1.1" />
    <circle cx="12" cy="35" r="1.9" fill="var(--art-gold)" />
  </svg>
);
const Star = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="m12 1.5 3 6.9 7.5.7-5.6 5 1.7 7.4L12 17.6 5.4 21.5l1.7-7.4-5.6-5 7.5-.7z" fill="var(--art-gold)" />
  </svg>
);
const Moon = () => (
  <svg viewBox="0 0 24 28" aria-hidden="true" focusable="false">
    <path d="M17 2A12 12 0 1 0 17 26 14 14 0 0 1 17 2Z" fill="var(--art-gold)" />
    <path d="m19 10 1 2.4 2.5.2-1.9 1.6.6 2.5-2.2-1.4-2.2 1.4.6-2.5-1.9-1.6 2.5-.2z" fill="var(--art-lamp)" />
  </svg>
);
const HANG = [Lantern, Star, Moon, Lantern, Star, Lantern, Moon, Star];

/** Ramadhan: a gold rope swagged across the top with lanterns, stars and crescents that sway, lamps that flicker warm, and a field of tiny stars. */
export function LanternStrip() {
  const { items, stars } = useMemo(() => {
    const r = seeded(11);
    const swag = (x) => 6 + 13 * Math.sin((Math.PI * (x % PERIOD)) / PERIOD);
    return {
      items: Array.from({ length: 16 }, (_, i) => {
        const x = 40 + i * ((W - 80) / 15);
        return { left: pct((x / W) * 100), top: pct((swag(x + 185 - 40) / H) * 100), Icon: HANG[i % HANG.length], d: (-r() * 4).toFixed(2), t: (3 + r() * 2).toFixed(2) };
      }),
      stars: Array.from({ length: 36 }, () => ({ left: pct(r() * 100), top: pct(r() * 100), d: (r() * 5).toFixed(2), t: (1.6 + r() * 2.6).toFixed(2) })),
    };
  }, []);
  let rope = "";
  for (let x = -20; x <= W + 20; x += 10) rope += `${rope ? "L" : "M"}${x} ${(6 + 13 * Math.sin((Math.PI * (((x + 145) % PERIOD) + PERIOD) % PERIOD) / PERIOD)).toFixed(1)}`;
  return (
    <div className={styles.lanterns}>
      {stars.map((p, i) => <i key={`t${i}`} className={styles.tiny} style={{ left: p.left, top: p.top, "--d": `${p.d}s`, "--t": `${p.t}s` }} />)}
      <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
        <path d={rope} fill="none" stroke="var(--art-gold)" strokeWidth="2.2" strokeLinecap="round" opacity=".95" />
        <path d={rope} fill="none" stroke="var(--season-white)" strokeWidth="1" strokeLinecap="round" className={styles.shimmer} pathLength="100" />
      </svg>
      {items.map(({ Icon, ...p }, i) => (
        <span key={i} className={styles.hang} style={{ left: p.left, top: p.top, "--d": `${p.d}s`, "--t": `${p.t}s` }}>
          <Icon />
        </span>
      ))}
    </div>
  );
}

const FLAGS = ["var(--neon-1)", "var(--neon-2)", "var(--neon-3)", "var(--neon-4)"];

/** Easter: pastel bunting on a swagged string with painted eggs that bob, and confetti that twinkles. */
export function BuntingStrip() {
  const { flags, confetti } = useMemo(() => {
    const r = seeded(5);
    const swag = (x) => 5 + 11 * Math.sin((Math.PI * (x % PERIOD)) / PERIOD);
    return {
      flags: Array.from({ length: 28 }, (_, i) => {
        const x = 20 + i * ((W - 40) / 27);
        return { left: pct((x / W) * 100), top: pct((swag(x) / H) * 100), c: FLAGS[i % 4], egg: i % 7 === 3, d: (-r() * 3).toFixed(2) };
      }),
      confetti: Array.from({ length: 30 }, () => ({ left: pct(r() * 100), top: pct(30 + r() * 65), c: FLAGS[Math.floor(r() * 4)], d: (r() * 5).toFixed(2), t: (1.5 + r() * 2).toFixed(2) })),
    };
  }, []);
  let rope = "";
  for (let x = -20; x <= W + 20; x += 10) rope += `${rope ? "L" : "M"}${x} ${(5 + 11 * Math.sin((Math.PI * (((x + 20) % PERIOD) + PERIOD) % PERIOD) / PERIOD)).toFixed(1)}`;
  return (
    <div className={styles.bunting}>
      {confetti.map((p, i) => <i key={`c${i}`} className={styles.confetti} style={{ left: p.left, top: p.top, "--c": p.c, "--d": `${p.d}s`, "--t": `${p.t}s` }} />)}
      <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
        <path d={rope} fill="none" stroke="var(--season-a)" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      {flags.map((f, i) => (f.egg
        ? <i key={i} className={styles.egg} style={{ left: f.left, top: f.top, "--c": f.c, "--d": `${f.d}s` }} />
        : <i key={i} className={styles.flag} style={{ left: f.left, top: f.top, "--c": f.c, "--d": `${f.d}s` }} />))}
    </div>
  );
}
