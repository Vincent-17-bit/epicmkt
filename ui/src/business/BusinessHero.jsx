import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft, faPlay, faShareNodes } from "@fortawesome/free-solid-svg-icons";
import { actionProps, isPreview } from "../preview.js";
import { resizedUrl, srcSetFor } from "../lib/imageUrl.js";
import Button from "../components/Button.jsx";
import { followPlaceholder } from "./storeShell.js";
import styles from "./BusinessPage.module.css";

const COVER_WIDTHS = [480, 800, 1200, 1600, 2000];
const LOGO_WIDTHS = [96, 192, 288];

function Cover({ url, className }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) return null;
  return (
    <img
      src={resizedUrl(url, 1200)}
      srcSet={srcSetFor(url, COVER_WIDTHS)}
      sizes="100vw"
      alt=""
      className={className}
      fetchPriority="high"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

function Logo({ url, name, icon }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <FontAwesomeIcon icon={icon} />;
  return (
    <img
      src={resizedUrl(url, 192)}
      srcSet={srcSetFor(url, LOGO_WIDTHS)}
      sizes="(min-width: 80rem) 112px, 72px"
      alt={`${name} logo`}
      className={styles.logoImg}
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

export default function BusinessHero({ business, icon, chips, actions, mode = "live", onBack, onShare }) {
  const [playing, setPlaying] = useState(false);
  const act = actionProps(isPreview(mode));
  const follow = followPlaceholder();
  const video = business.heroVideoUrl;

  return (
    <header className={styles.hero} id="store-hero">
      <div className={styles.coverWrap}>
        <div className={styles.cover}>
          {video && (
            <div className={styles.slide}>
              {playing ? (
                <video className={styles.coverImg} src={video} poster={business.coverUrl || undefined} controls autoPlay playsInline preload="none" />
              ) : (
                <>
                  <Cover url={business.coverUrl} className={styles.coverImg} />
                  <button type="button" className={styles.play} aria-label="Play video" {...act.button(() => setPlaying(true))}>
                    <FontAwesomeIcon icon={faPlay} />
                  </button>
                </>
              )}
            </div>
          )}
          <div className={styles.slide}>
            <Cover url={business.coverUrl} className={styles.coverImg} />
          </div>
        </div>
        <button type="button" className={`${styles.coverBtn} ${styles.back}`} aria-label="Back" {...act.button(onBack)}>
          <FontAwesomeIcon icon={faArrowLeft} />
        </button>
        <button type="button" className={`${styles.coverBtn} ${styles.shareBtn}`} aria-label="Share" {...act.button(onShare)}>
          <FontAwesomeIcon icon={faShareNodes} />
        </button>
      </div>
      <div className={styles.cardWrap}>
        <div className={styles.heroCard}>
          <span className={styles.logo}>
            <Logo url={business.logoUrl} name={business.name} icon={icon} />
          </span>
          <div className={styles.titles}>
            <h1 className={styles.name}>{business.name}</h1>
            <p className={styles.where}>
              {business.category?.singular} · {business.area}, {business.county}
            </p>
            {follow.count != null && <p className={styles.followers}>{follow.label}</p>}
          </div>
          <div className={styles.chipRow}>{chips}</div>
          <div className={styles.side}>
            <Button className={styles.followBtn} variant="secondary" disabled={follow.disabled} aria-disabled={follow.disabled}>
              Follow
            </Button>
            {actions}
          </div>
        </div>
      </div>
    </header>
  );
}
