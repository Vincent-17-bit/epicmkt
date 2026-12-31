import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faImage, faPlug, faPlus, faPuzzlePiece } from "@fortawesome/free-solid-svg-icons";
import { cleanWorksWith, worksWithTitle } from "@epicmkt/shared";
import styles from "./ItemWorksWith.module.css";

const SHOWN = 8;

export default function ItemWorksWith({ worksWith, picture }) {
  const w = cleanWorksWith(worksWith);
  const [all, setAll] = useState(false);
  const [broken, setBroken] = useState("");
  const [brokenPartner, setBrokenPartner] = useState("");
  if (!w) return null;
  const fits = w.fits ?? [];
  // The other product's own picture; the plug icon stands in when there is none or it will not load.
  const photo = w.partner?.image && w.partner.image !== brokenPartner ? w.partner.image : null;
  const visible = all ? fits : fits.slice(0, SHOWN);
  return (
    <section className={styles.block} aria-labelledby="works-with-title">
      <h3 id="works-with-title" className={styles.title}>
        <FontAwesomeIcon icon={faPuzzlePiece} className={styles.titleIcon} aria-hidden="true" />
        {worksWithTitle(w)}
      </h3>
      {w.note && <p className={styles.note}>{w.note}</p>}
      {w.partner && (
        <div className={styles.sum}>
          <div className={styles.part}>
            <span className={styles.thumb}>
              {picture && broken !== picture ? <img src={picture} alt="" loading="lazy" decoding="async" onError={() => setBroken(picture)} /> : <FontAwesomeIcon icon={faImage} className={styles.blank} aria-hidden="true" />}
            </span>
            <span className={styles.cap}>This item</span>
          </div>
          <span className={styles.op} aria-hidden="true"><FontAwesomeIcon icon={faPlus} /></span>
          <div className={styles.part}>
            <span className={styles.partner} data-photo={photo ? "" : undefined}>
              {photo ? (
                <span className={styles.partnerShot}><img src={photo} alt="" loading="lazy" decoding="async" onError={() => setBrokenPartner(photo)} /></span>
              ) : (
                <FontAwesomeIcon icon={faPlug} className={styles.partnerIcon} aria-hidden="true" />
              )}
              <span>{w.partner.name}</span>
            </span>
            <span className={styles.cap} data-required={w.partner.required ? "" : undefined}>{w.partner.required ? "Required" : "Optional"}</span>
          </div>
        </div>
      )}
      {w.partner && w.result && <p className={styles.result}><span className={styles.resultLead}>Together</span> <q>{w.result}</q></p>}
      {fits.length > 0 && (
        <div className={styles.fits}>
          <p className={styles.fitsTitle}>Compatible with</p>
          <ul className={styles.chips}>
            {visible.map((f) => (
              <li key={f} className={styles.chip}>
                <FontAwesomeIcon icon={faCheck} className={styles.tick} aria-hidden="true" />
                <span>{f}</span>
              </li>
            ))}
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
