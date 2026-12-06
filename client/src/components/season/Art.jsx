import { useId } from "react";
import { seeded } from "./rand.js";
import styles from "./Art.module.css";

const BULBS = [
  [110, 48], [100, 68], [121, 70], [90, 90], [111, 88], [132, 92],
  [110, 100], [96, 118], [124, 120], [80, 142], [104, 144], [130, 146], [150, 140],
  [110, 150], [84, 170], [116, 172], [144, 168], [60, 196], [92, 200], [126, 198], [160, 194], [44, 222], [80, 224], [112, 226], [146, 224], [176, 222],
];
const COL = ["var(--neon-1)", "var(--neon-2)", "var(--neon-3)", "var(--neon-4)"];
const STAR5 = "m0-1 .29.6.66.1-.48.46.12.66L0 .5l-.59.31.12-.66-.48-.46.66-.1z";

/** A Christmas tree with twinkling coloured lights, a glowing star, gold garlands and wrapped gifts. */
export function Tree() {
  const id = useId().replace(/:/g, "");
  return (
    <svg className={styles.scene} viewBox="0 0 220 290" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}t`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--art-tree-a)" /><stop offset="1" stopColor="var(--art-tree-b)" /></linearGradient>
        <radialGradient id={`${id}h`}><stop offset="0" stopColor="var(--art-gold)" stopOpacity=".45" /><stop offset="1" stopColor="var(--art-gold)" stopOpacity="0" /></radialGradient>
        <filter id={`${id}g`} x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="3.5" /></filter>
      </defs>
      <circle cx="110" cy="150" r="128" fill={`url(#${id}h)`} className={styles.halo} />
      <rect x="98" y="236" width="24" height="30" rx="3" fill="var(--art-trunk)" />
      <path d="M110 120 194 236Q152 250 110 238 68 250 26 236Z" fill={`url(#${id}t)`} />
      <path d="M110 70 172 168Q141 180 110 170 79 180 48 168Z" fill={`url(#${id}t)`} />
      <path d="M110 26 152 108Q131 118 110 110 89 118 68 108Z" fill={`url(#${id}t)`} />
      <g fill="none" stroke="var(--art-gold)" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="1 6" opacity=".95">
        <path d="M52 192Q110 218 168 192" /><path d="M62 138Q110 158 158 138" /><path d="M80 82Q110 96 140 82" />
      </g>
      {BULBS.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="4.6" fill={COL[i % 4]} className={styles.bulb} style={{ "--d": `${(i * 0.23).toFixed(2)}s`, "--c": COL[i % 4] }} />
      ))}
      <g transform="translate(110 20) scale(26)">
        <path d={STAR5} fill="var(--art-gold)" filter={`url(#${id}g)`} className={styles.starGlow} />
        <path d={STAR5} fill="var(--art-gold)" className={styles.starCore} />
      </g>
      <g>
        <rect x="30" y="248" width="40" height="30" rx="3" fill="var(--art-gift)" /><rect x="47" y="248" width="6" height="30" fill="var(--art-gold)" /><rect x="30" y="259" width="40" height="6" fill="var(--art-gold)" />
        <rect x="150" y="254" width="34" height="24" rx="3" fill="var(--neon-4)" /><rect x="164" y="254" width="6" height="24" fill="var(--art-gold)" /><rect x="150" y="262" width="34" height="5" fill="var(--art-gold)" />
        <rect x="84" y="262" width="26" height="16" rx="3" fill="var(--neon-2)" /><rect x="94" y="262" width="5" height="16" fill="var(--season-white)" />
      </g>
      {[[40, 60, 5], [182, 90, 7], [26, 150, 4], [196, 170, 5], [168, 36, 4]].map(([x, y, r], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${r})`}><path d={STAR5} fill="var(--season-white)" className={styles.twinkle} style={{ "--d": `${i * 0.6}s` }} /></g>
      ))}
    </svg>
  );
}

/** A glowing gold crescent with stars that twinkle and a lantern that sways. */
export function MoonScene() {
  const id = useId().replace(/:/g, "");
  return (
    <svg className={styles.scene} viewBox="0 0 240 260" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--season-c)" /><stop offset=".45" stopColor="var(--art-gold)" /><stop offset="1" stopColor="var(--art-lamp)" /></linearGradient>
        <radialGradient id={`${id}h`}><stop offset="0" stopColor="var(--art-gold)" stopOpacity=".4" /><stop offset="1" stopColor="var(--art-gold)" stopOpacity="0" /></radialGradient>
        <filter id={`${id}g`} x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="6" /></filter>
      </defs>
      <circle cx="120" cy="140" r="120" fill={`url(#${id}h)`} className={styles.halo} />
      <g transform="translate(40 30) scale(2.2)">
        <path d="M62 6A44 44 0 1 0 62 94A52 52 0 0 1 62 6Z" fill="var(--art-gold)" filter={`url(#${id}g)`} opacity=".7" />
        <path d="M62 6A44 44 0 1 0 62 94A52 52 0 0 1 62 6Z" fill={`url(#${id}m)`} />
      </g>
      <g transform="translate(176 150) scale(17)"><path d={STAR5} fill="var(--art-gold)" className={styles.starGlow} /></g>
      {[[200, 196, 7], [60, 20, 6], [18, 118, 5], [124, 244, 6], [156, 30, 5], [226, 120, 4]].map(([x, y, r], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${r})`}><path d={STAR5} fill="var(--season-white)" className={styles.twinkle} style={{ "--d": `${i * 0.5}s` }} /></g>
      ))}
      <g className={styles.swing} style={{ transformOrigin: "212px 0" }}>
        <path d="M212 0v60" stroke="var(--art-gold)" strokeWidth="1.6" />
        <path d="M200 70h24l-4-9h-16z" fill="var(--art-gold)" />
        <path d="M201 70c-8 10-8 34 0 44h22c8-10 8-34 0-44z" fill="var(--art-lamp)" className={styles.lamp} />
        <path d="M212 70v44M205 72c-3 10-3 30 0 40M219 72c3 10 3 30 0 40" stroke="var(--season-deep)" strokeWidth="1.6" fill="none" opacity=".6" />
        <path d="M198 114h28l-3 8h-22z" fill="var(--art-gold)" /><circle cx="212" cy="130" r="3.4" fill="var(--art-gold)" />
      </g>
    </svg>
  );
}

/** Three painted eggs that bob, with spring flowers. */
export function EggScene() {
  const id = useId().replace(/:/g, "");
  const EGG = "M50 0C80 0 100 52 100 84A50 50 0 0 1 0 84C0 52 20 0 50 0Z";
  const eggs = [
    { x: 8, y: 86, s: 0.95, fill: "var(--season-a)", pat: "zig", d: 0 },
    { x: 92, y: 60, s: 1.12, fill: "var(--season-end)", pat: "dots", d: 0.7 },
    { x: 56, y: 140, s: 0.82, fill: "var(--season-b)", pat: "bands", d: 1.3 },
  ];
  return (
    <svg className={styles.scene} viewBox="0 0 230 270" aria-hidden="true" focusable="false">
      <defs>{eggs.map((_, i) => <clipPath id={`${id}c${i}`} key={i}><path d={EGG} /></clipPath>)}</defs>
      <ellipse cx="115" cy="256" rx="104" ry="10" fill="var(--season-d)" opacity=".45" />
      {eggs.map((e, i) => (
        <g key={i} transform={`translate(${e.x} ${e.y}) scale(${e.s})`}>
          <g className={styles.bob} style={{ "--d": `${e.d}s` }}>
            <path d={EGG} fill={e.fill} />
            <g clipPath={`url(#${id}c${i})`} fill="none" stroke="var(--season-white)" strokeWidth="6" opacity=".9">
              {e.pat === "zig" && <path d="M-4 50 14 38 32 50 50 38 68 50 86 38 104 50M-4 80 14 68 32 80 50 68 68 80 86 68 104 80" />}
              {e.pat === "dots" && [[30, 40], [64, 36], [46, 70], [78, 78], [22, 88], [50, 108]].map(([x, y], k) => <circle key={k} cx={x} cy={y} r="6" fill="var(--season-white)" stroke="none" />)}
              {e.pat === "bands" && <path d="M-4 52H104M-4 82H104M-4 112H104" stroke="var(--season-a)" />}
            </g>
            <ellipse cx="34" cy="34" rx="8" ry="14" fill="var(--season-white)" opacity=".35" transform="rotate(20 34 34)" />
          </g>
        </g>
      ))}
      {[[14, 232], [210, 236], [120, 250]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>{[0, 72, 144, 216, 288].map((r) => <ellipse key={r} cx="0" cy="-6" rx="3.4" ry="6" fill={COL[(i + 1) % 4]} transform={`rotate(${r})`} />)}<circle r="3" fill="var(--season-b)" /></g>
      ))}
    </svg>
  );
}

/** A big yellow sale tag with a percent sign and flashing bolts. */
export function TagScene() {
  const r = seeded(3);
  return (
    <svg className={styles.scene} viewBox="0 0 240 240" aria-hidden="true" focusable="false">
      <g className={styles.swing} style={{ transformOrigin: "120px 20px" }}>
        <path d="M120 0V40" stroke="var(--season-b)" strokeWidth="3" />
        <g transform="rotate(-8 120 130)">
          <path d="M60 50H180L210 90V196A14 14 0 0 1 196 210H64A14 14 0 0 1 50 196V90Z" fill="var(--season-b)" />
          <circle cx="120" cy="72" r="9" fill="var(--season-deep)" />
          <text x="130" y="170" textAnchor="middle" fontSize="110" fontWeight="900" fill="var(--season-deep)" fontFamily="inherit">%</text>
          <path d="M70 188H190" stroke="var(--season-deep)" strokeWidth="5" strokeDasharray="10 8" opacity=".5" />
        </g>
      </g>
      {[[22, 60, 1], [212, 40, 0.8], [30, 180, 0.7], [214, 184, 1]].map(([x, y, s], i) => (
        <path key={i} transform={`translate(${x} ${y}) scale(${s})`} d="M14 0 3 18h7l-2 14 13-20h-8z" fill="var(--season-d)" className={styles.flashBolt} style={{ "--d": `${(r() * 2).toFixed(2)}s` }} />
      ))}
    </svg>
  );
}

export const SCENES = { christmas: Tree, ramadhan: MoonScene, easter: EggScene, blackfriday: TagScene };

/** The large artwork on the right of the home hero. */
export default function SeasonHeroArt({ theme }) {
  const Scene = SCENES[theme];
  if (!Scene) return null;
  return (
    <div className={styles.heroArt} data-season={theme} aria-hidden="true" data-testid="season-art">
      <Scene />
    </div>
  );
}
