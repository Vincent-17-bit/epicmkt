import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronLeft, faChevronRight, faPause, faPlay } from "@fortawesome/free-solid-svg-icons";
import { t } from "../../i18n/index.js";
import { useMediaQuery } from "@epicmkt/ui";
import { SLIDES } from "../../data/heroSlides.js";
import styles from "./HeroBanner.module.css";

const DELAY = 6000;

// The photo, or the drawing when there is no photo or its address stops working.
function Picture({ item }) {
  const [failed, setFailed] = useState(false);
  const src = item.photo && !failed ? item.photo : `/trending/${item.image}`;
  return <img src={src} alt="" width="160" height="160" decoding="async" draggable="false" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

/** The rotating banner at the top of the home page. Swipes by touch; stops while in use or when motion is reduced. */
export default function HeroBanner() {
  const track = useRef(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const still = useMediaQuery("(prefers-reduced-motion: reduce)");

  const go = (next) => {
    const to = (next + SLIDES.length) % SLIDES.length;
    setIndex(to);
    track.current?.scrollTo?.({ left: to * track.current.clientWidth, behavior: still ? "auto" : "smooth" });
  };

  useEffect(() => {
    if (paused || held || still) return undefined;
    const timer = setTimeout(() => go(index + 1), DELAY);
    return () => clearTimeout(timer);
  });

  const onScroll = () => {
    const el = track.current;
    if (el?.clientWidth) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };

  return (
    <section
      className={styles.hero}
      data-tone={SLIDES[index].tone}
      aria-roledescription="carousel"
      aria-label={t("home.hero.label")}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      onTouchStart={() => setPaused(true)}
    >
      <div className={styles.track} ref={track} onScroll={onScroll}>
        {SLIDES.map((slide, i) => (
          <div key={slide.id} className={styles.slide} data-tone={slide.tone} data-flip={slide.flip || undefined} aria-roledescription="slide" {...(i === index ? {} : { inert: "" })}>
            <div className={styles.copy}>
              <h2 className={styles.title}>{t(`home.hero.${slide.id}.title`)}</h2>
              <p className={styles.text}>{t(`home.hero.${slide.id}.text`)}</p>
              <Link className={styles.cta} to={slide.to}>
                {t(`home.hero.${slide.id}.cta`)}
              </Link>
            </div>
            <ul className={styles.items} data-art={slide.art}>
              {slide.items.map((item) => (
                <li key={item.id}>
                  <Link className={styles.item} to={item.to} draggable="false">
                    <span className={styles.art}>{item.icon ? <FontAwesomeIcon icon={item.icon} aria-hidden="true" /> : <Picture item={item} />}</span>
                    <span className={styles.name}>{t(item.label)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className={styles.dots}>
        {SLIDES.map((slide, i) => (
          <button key={slide.id} type="button" className={styles.dot} aria-label={`${t("home.hero.show")} ${i + 1}`} aria-current={i === index} onClick={() => go(i)} />
        ))}
      </div>
      <div className={styles.controls}>
        <button type="button" className={styles.control} aria-label={t("home.hero.prev")} onClick={() => go(index - 1)}>
          <FontAwesomeIcon icon={faChevronLeft} />
        </button>
        <button type="button" className={styles.control} aria-label={t("home.hero.next")} onClick={() => go(index + 1)}>
          <FontAwesomeIcon icon={faChevronRight} />
        </button>
        {!still && (
          <button type="button" className={styles.control} aria-label={t(paused ? "home.hero.play" : "home.hero.pause")} onClick={() => setPaused((v) => !v)}>
            <FontAwesomeIcon icon={paused ? faPlay : faPause} />
          </button>
        )}
      </div>
    </section>
  );
}
