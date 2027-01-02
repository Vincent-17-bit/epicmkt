import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faChevronLeft, faChevronRight, faPause, faPlay } from "@fortawesome/free-solid-svg-icons";
import { t } from "../../i18n/index.js";
import { useMediaQuery } from "@epicmkt/ui";
import { SLIDES } from "../../data/heroSlides.js";
import styles from "./HeroBanner.module.css";

const DELAY = 4000;

const byKeyboard = (element) => {
  try {
    return element.matches(":focus-visible");
  } catch {
    return false;
  }
};

// The photo, or the drawing when there is no photo or its address stops working.
function Picture({ item }) {
  const [failed, setFailed] = useState(false);
  const src = item.picture ?? (item.photo && !failed ? item.photo : `/trending/${item.image}`);
  return <img src={src} alt="" width="160" height="160" decoding="async" draggable="false" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

/** The rotating banner at the top of the home page. Swipes by touch; stops while in use or when motion is reduced. */
export default function HeroBanner() {
  const swipeFrom = useRef(null);
  // `from` is the slide that is leaving and `dir` the way it all moves: 1 forward, -1 back. Slides are stacked, not
  // laid in a row, so going from the last to the first moves forward like any other step.
  const [{ index, from, dir }, setView] = useState({ index: 0, from: null, dir: 1 });
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [broken, setBroken] = useState([]);
  const still = useMediaQuery("(prefers-reduced-motion: reduce)");

  const go = (next, way = next > index ? 1 : -1) => {
    const to = (next + SLIDES.length) % SLIDES.length;
    if (to !== index) setView({ index: to, from: index, dir: way });
  };
  const forward = () => go(index + 1, 1);
  const back = () => go(index - 1, -1);

  const onPointerUp = (event) => {
    const moved = swipeFrom.current === null ? 0 : event.clientX - swipeFrom.current;
    swipeFrom.current = null;
    if (Math.abs(moved) > 40) (moved < 0 ? forward : back)();
  };

  useEffect(() => {
    if (paused || held || still) return undefined;
    const timer = setTimeout(forward, DELAY);
    return () => clearTimeout(timer);
  });

  return (
    <section
      className={styles.hero}
      data-tone={SLIDES[index].tone}
      aria-roledescription="carousel"
      aria-label={t("home.hero.label")}
      // Only a real mouse or the keyboard holds the slides. Phones fake a hover on tap and never end it, and a finger
      // brushing past while scrolling must not stop them; the pause button is there for that.
      onPointerEnter={(event) => event.pointerType === "mouse" && setHeld(true)}
      onPointerLeave={(event) => event.pointerType === "mouse" && setHeld(false)}
      onFocus={(event) => setHeld(byKeyboard(event.target))}
      onBlur={() => setHeld(false)}
    >
      <div
        className={styles.track}
        style={{ "--dir": dir }}
        onPointerDown={(event) => {
          swipeFrom.current = event.pointerType === "mouse" ? null : event.clientX;
        }}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          swipeFrom.current = null;
        }}
      >
        {SLIDES.map((slide, i) => {
          const photo = slide.image && !broken.includes(slide.id) ? slide.image : null;
          return (
          <div data-move={i === index ? (from === null ? "still" : "in") : i === from ? "out" : undefined} data-photo={photo ? true : undefined} key={slide.id} className={styles.slide} data-tone={slide.tone} data-flip={slide.flip || undefined} aria-roledescription="slide" {...(i === index ? {} : { inert: "" })}>
            {photo && <img className={styles.wash} src={photo} alt="" aria-hidden="true" loading="lazy" decoding="async" referrerPolicy="no-referrer" />}
            <div className={styles.copy}>
              <h2 className={styles.title}>{t(`home.hero.${slide.id}.title`)}</h2>
              {slide.points ? (
                <ul className={styles.points}>
                  {slide.points.map((point) => (
                    <li key={point}>
                      <FontAwesomeIcon icon={faCheck} aria-hidden="true" />
                      {t(`home.hero.${slide.id}.${point}`)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.text}>{t(`home.hero.${slide.id}.text`)}</p>
              )}
              <Link className={styles.cta} to={slide.to}>
                {t(`home.hero.${slide.id}.cta`)}
              </Link>
            </div>
            {!photo && slide.picture ? (
              <Link className={styles.photo} data-picture to={slide.to} aria-label={t(`home.hero.${slide.id}.cta`)} tabIndex={-1} draggable="false">
                <img src={slide.picture} alt="" draggable="false" />
              </Link>
            ) : photo ? (
              <Link className={styles.photo} to={slide.to} aria-label={t(`home.hero.${slide.id}.cta`)} tabIndex={-1} draggable="false">
                <img src={photo} alt="" loading="lazy" decoding="async" draggable="false" referrerPolicy="no-referrer" onError={() => setBroken((ids) => [...ids, slide.id])} />
              </Link>
            ) : (
            <ul className={styles.items} data-art={slide.art} data-shine={slide.shine || undefined}>
              {slide.items.map((item) => (
                <li key={item.id}>
                  <Link className={styles.item} to={item.to} draggable="false">
                    <span className={styles.art}>{item.icon && !item.picture ? <FontAwesomeIcon icon={item.icon} aria-hidden="true" /> : <Picture item={item} />}</span>
                    <span className={styles.name}>{t(item.label)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            )}
          </div>
          );
        })}
      </div>
      <div className={styles.dots}>
        {SLIDES.map((slide, i) => (
          <button key={slide.id} type="button" className={styles.dot} aria-label={`${t("home.hero.show")} ${i + 1}`} aria-current={i === index} onClick={() => go(i)} />
        ))}
      </div>
      <div className={styles.controls}>
        <button type="button" className={styles.control} aria-label={t("home.hero.prev")} onClick={back}>
          <FontAwesomeIcon icon={faChevronLeft} />
        </button>
        <button type="button" className={styles.control} aria-label={t("home.hero.next")} onClick={forward}>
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
