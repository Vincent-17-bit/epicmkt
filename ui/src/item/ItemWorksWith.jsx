import { useState } from "react";
import { cleanWorksWith, worksWithTitle } from "@epicmkt/shared";
import styles from "./ItemWorksWith.module.css";

const SHOWN = 8;

export default function ItemWorksWith({ worksWith, picture }) {
  const w = cleanWorksWith(worksWith);
  const [all, setAll] = useState(false);
  if (!w) return null;
  const fits = w.fits ?? [];
  const visible = all ? fits : fits.slice(0, SHOWN);
  return (
    <section className={styles.block} aria-labelledby="works-with-title">
      <h3 id="works-with-title" className={styles.title}>{worksWithTitle(w)}</h3>
      {w.note && <p className={styles.note}>{w.note}</p>}
      {w.partner && (
        <div className={styles.sum}>
          <div className={styles.part}>
            <span className={styles.thumb}>{picture ? <img src={picture} alt="" loading="lazy" decoding="async" /> : null}</span>
            <span className={styles.cap}>This item</span>
          </div>
          <span className={styles.op} aria-hidden="true">+</span>
          <div className={styles.part}>
            <span className={styles.partner}>{w.partner.name}</span>
            <span className={styles.cap} data-required={w.partner.required ? "" : undefined}>{w.partner.required ? "Required" : "Optional"}</span>
          </div>
          {w.result && (
            <>
              <span className={styles.op} aria-hidden="true">=</span>
              <q className={styles.result}>{w.result}</q>
            </>
          )}
        </div>
      )}
      {fits.length > 0 && (
        <div className={styles.fits}>
          <p className={styles.fitsTitle}>Compatible with</p>
          <ul className={styles.chips}>
            {visible.map((f) => <li key={f} className={styles.chip}>{f}</li>)}
          </ul>
          {fits.length > SHOWN && (
            <button type="button" className={styles.more} aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? "See less" : `See all ${fits.length}`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
