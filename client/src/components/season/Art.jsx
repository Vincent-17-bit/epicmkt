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

/** A bunny in a violet bow tie beside a basket of painted eggs, with spring flowers. Its ears twitch and it blinks. */
export function BunnyScene() {
  const id = useId().replace(/:/g, "");
  const Tulip = ({ x, y, c, s = 1 }) => (
    <g transform={`translate(${x} ${y}) scale(${s})`} className={styles.sway}>
      <path d="M0 0V-24" stroke="var(--season-d)" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M-7 -24C-8 -36 -3 -40 0 -44 3 -40 8 -36 7 -24Z" fill={c} />
      <path d="M-7 -24 -3 -34 0 -26 3 -34 7 -24Z" fill="var(--season-white)" opacity=".35" />
    </g>
  );
  return (
    <svg className={styles.scene} viewBox="0 0 270 280" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${id}s`}><stop offset="0" stopColor="var(--season-b)" stopOpacity=".55" /><stop offset="1" stopColor="var(--season-b)" stopOpacity="0" /></radialGradient>
        <clipPath id={`${id}e`}><path d="M25 0C40 0 50 26 50 42A25 25 0 0 1 0 42C0 26 10 0 25 0Z" /></clipPath>
      </defs>
      <circle cx="130" cy="150" r="130" fill={`url(#${id}s)`} className={styles.halo} />
      <path d="M0 262C50 250 90 258 135 252S225 250 270 258V280H0Z" fill="var(--season-d)" />
      <ellipse cx="108" cy="262" rx="74" ry="9" fill="var(--season-deep)" opacity=".3" />
      <g transform="translate(8 268)"><Tulip x={0} y={0} c="var(--neon-2)" /><Tulip x={22} y={4} c="var(--neon-3)" s={0.8} /></g>
      <g transform="translate(250 270)"><Tulip x={0} y={0} c="var(--neon-1)" s={0.9} /><Tulip x={-20} y={4} c="var(--neon-2)" s={0.75} /></g>
      <g className={styles.earL} style={{ transformOrigin: "86px 92px" }}>
        <ellipse cx="86" cy="40" rx="17" ry="50" fill="var(--season-white)" transform="rotate(-10 86 40)" />
        <ellipse cx="86" cy="44" rx="8" ry="36" fill="var(--neon-2)" opacity=".75" transform="rotate(-10 86 44)" />
      </g>
      <g className={styles.earR} style={{ transformOrigin: "134px 92px" }}>
        <ellipse cx="134" cy="40" rx="17" ry="50" fill="var(--season-white)" transform="rotate(12 134 40)" />
        <ellipse cx="134" cy="44" rx="8" ry="36" fill="var(--neon-2)" opacity=".75" transform="rotate(12 134 44)" />
      </g>
      <circle cx="176" cy="226" r="19" fill="var(--season-white)" />
      <ellipse cx="108" cy="204" rx="62" ry="58" fill="var(--season-white)" />
      <ellipse cx="108" cy="214" rx="38" ry="40" fill="var(--season-c)" opacity=".5" />
      <ellipse cx="62" cy="256" rx="26" ry="11" fill="var(--season-white)" /><ellipse cx="154" cy="256" rx="26" ry="11" fill="var(--season-white)" />
      <ellipse cx="86" cy="240" rx="12" ry="18" fill="var(--season-white)" /><ellipse cx="130" cy="240" rx="12" ry="18" fill="var(--season-white)" />
      <circle cx="110" cy="128" r="46" fill="var(--season-white)" />
      <circle cx="88" cy="138" r="9" fill="var(--neon-2)" opacity=".45" /><circle cx="132" cy="138" r="9" fill="var(--neon-2)" opacity=".45" />
      <g className={styles.blink}><circle cx="93" cy="120" r="5.2" fill="var(--season-deep)" /><circle cx="127" cy="120" r="5.2" fill="var(--season-deep)" /><circle cx="94.6" cy="118.2" r="1.7" fill="var(--season-white)" /><circle cx="128.6" cy="118.2" r="1.7" fill="var(--season-white)" /></g>
      <path d="M104 134h12l-6 7z" fill="var(--neon-2)" />
      <path d="M110 141v5M110 146q-6 6-12 2M110 146q6 6 12 2" stroke="var(--season-deep)" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      <path d="M78 134l-22-4M78 140l-22 4M142 134l22-4M142 140l22 4" stroke="var(--season-deep)" strokeWidth="1.2" strokeLinecap="round" opacity=".45" />
      <path d="M110 170l-22-10v20zM110 170l22-10v20z" fill="var(--season-a)" /><circle cx="110" cy="170" r="6" fill="var(--season-a)" /><circle cx="108.5" cy="168.5" r="2" fill="var(--season-white)" opacity=".5" />
      <g transform="translate(172 196)">
        <path d="M0 20H92L82 66Q80 72 74 72H18Q12 72 10 66Z" fill="var(--art-trunk)" />
        <path d="M6 32H86M10 46H82M14 60H78" stroke="var(--art-lamp)" strokeWidth="2.2" opacity=".55" />
        <path d="M6 20Q46 -40 86 20" stroke="var(--art-trunk)" strokeWidth="5" fill="none" strokeLinecap="round" />
        {[[18, 6, "var(--neon-1)", 0], [46, -4, "var(--neon-2)", 0.4], [72, 6, "var(--neon-3)", 0.8]].map(([x, y, c, d], i) => (
          <g key={i} transform={`translate(${x - 12} ${y - 8}) scale(0.9)`}><g className={styles.bob} style={{ "--d": `${d}s` }}>
            <path d="M25 0C40 0 50 26 50 42A25 25 0 0 1 0 42C0 26 10 0 25 0Z" fill={c} /><g clipPath={`url(#${id}e)`}><path d="M-2 22 12 14 26 22 40 14 54 22M-2 40 12 32 26 40 40 32 54 40" stroke="var(--season-white)" strokeWidth="4" fill="none" opacity=".9" /></g>
          </g></g>
        ))}
      </g>
      {[[34, 60, 4], [232, 70, 5], [240, 150, 3.5]].map(([x, y, r], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${r})`}><path d={STAR5} fill="var(--season-white)" className={styles.twinkle} style={{ "--d": `${i * 0.7}s` }} /></g>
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

export const SCENES = { christmas: Tree, ramadhan: MoonScene, easter: BunnyScene, blackfriday: TagScene };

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
