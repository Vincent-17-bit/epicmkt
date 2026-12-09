import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft, faPlay, faShareNodes } from "@fortawesome/free-solid-svg-icons";
import { actionProps, isPreview } from "../preview.js";
import Button from "../components/Button.jsx";
import { followPlaceholder } from "./storeShell.js";
import styles from "./BusinessPage.module.css";

export default function BusinessHero({ business, icon, chips, highlights, actions, mode = "live", onBack, onShare }) {
  const act = actionProps(isPreview(mode));
  const [playing, setPlaying] = useState(false);
  const follow = followPlaceholder();
  const video = business.heroVideoUrl;

  return (
    <header className={styles.hero}>
      <div className={styles.coverWrap}>
        <div className={styles.cover}>
          {video && (
            <div className={styles.slide}>
              {playing ? (
                <video className={styles.coverImg} src={video} poster={business.coverUrl || undefined} controls autoPlay playsInline preload="none" />
              ) : (
                <>
                  {business.coverUrl && <img src={business.coverUrl} alt="" className={styles.coverImg} decoding="async" />}
                  <button type="button" className={styles.play} aria-label="Play video" {...act.button(() => setPlaying(true))}>
                    <FontAwesomeIcon icon={faPlay} />
                  </button>
                </>
              )}
            </div>
          )}
          <div className={styles.slide}>
            {business.coverUrl && <img src={business.coverUrl} alt="" className={styles.coverImg} decoding="async" />}
          </div>
        </div>
        <button type="button" className={`${styles.coverBtn} ${styles.back}`} aria-label="Back" {...act.button(onBack)}>
          <FontAwesomeIcon icon={faArrowLeft} />
        </button>
        <button type="button" className={`${styles.coverBtn} ${styles.shareBtn}`} aria-label="Share" {...act.button(onShare)}>
          <FontAwesomeIcon icon={faShareNodes} />
        </button>
      </div>
      <div className={styles.heroInner}>
        <span className={styles.logo}>
          {business.logoUrl ? <img src={business.logoUrl} alt={`${business.name} logo`} className={styles.logoImg} decoding="async" /> : <FontAwesomeIcon icon={icon} />}
        </span>
        <div className={styles.titles}>
          <h1 className={styles.name}>{business.name}</h1>
          <p className={styles.followers}>{follow.label}</p>
          <p className={styles.where}>
            {business.category?.singular} · {business.area}, {business.county}
          </p>
          {business.tagline && <p className={styles.tagline}>{business.tagline}</p>}
        </div>
        <Button className={styles.followBtn} disabled={follow.disabled} aria-disabled={follow.disabled}>
          Follow
        </Button>
        <div className={styles.chipRow}>
          {chips}
          {highlights}
        </div>
        {actions && <div className={styles.heroActions}>{actions}</div>}
      </div>
    </header>
  );
}
