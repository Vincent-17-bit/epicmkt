import { Children, useCallback, useEffect, useRef, useState } from "react";
import { scrollBehavior } from "../../lib/motion.js";
import { cancelMeasure, queueMeasure, watchSize } from "@epicmkt/ui";
import SeeMoreButton from "../browse/SeeMoreButton.jsx";
import EdgeArrows from "./EdgeArrows.jsx";
import styles from "./Carousel.module.css";

const EDGE_SLACK = 2;
const DRAG_THRESHOLD = 5;

/**
 * The one horizontal section used on the home page: a title and a "See more" button above a
 * row with edge arrows, that scrolls by swipe, mouse drag, keyboard or the arrows. `variant` picks how many cards fit across
 * ("tile" for small store tiles, "showcase" for the larger featured cards); the card width comes from that, so the
 * row looks the same on a phone, a tablet and a wide screen, with a peek of the next card to show there is more.
 */
export default function Carousel({
  id,
  title,
  subtitle,
  seeMoreTo,
  seeMoreLabel,
  seeMoreText,
  prevLabel = "Show previous",
  nextLabel = "Show next",
  variant = "tile",
  busy = false,
  children
}) {
  const trackRef = useRef(null);
  const drag = useRef({ active: false, moved: false, startX: 0, startLeft: 0 });
  const [edge, setEdge] = useState({ start: true, end: true });
  const [dragging, setDragging] = useState(false);
  const count = Children.count(children);

  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    queueMeasure(
      track,
      () => ({ left: track.scrollLeft, max: track.scrollWidth - track.clientWidth }),
      ({ left, max }) => setEdge((prev) => {
        const next = { start: left <= EDGE_SLACK, end: left >= max - EDGE_SLACK };
        return prev.start === next.start && prev.end === next.end ? prev : next;
      })
    );
  }, []);

  useEffect(() => {
    if (typeof ResizeObserver === "undefined") measure();
    const track = trackRef.current;
    if (!track) return undefined;
    const stop = watchSize(track, measure);
    return () => {
      cancelMeasure(track);
      stop();
    };
  }, [measure, count]);

  const page = (dir) => () => {
    const track = trackRef.current;
    const first = track?.firstElementChild;
    if (!track || !first) return;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    const step = first.getBoundingClientRect().width + gap;
    const whole = Math.max(1, Math.floor((track.clientWidth + gap) / step));
    track.scrollBy({ left: dir * whole * step, behavior: scrollBehavior() });
  };

  const onPointerDown = (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    drag.current = { active: true, moved: false, startX: event.clientX, startLeft: trackRef.current.scrollLeft };
  };

  const onPointerMove = (event) => {
    const state = drag.current;
    if (!state.active) return;
    const delta = event.clientX - state.startX;
    if (!state.moved && Math.abs(delta) > DRAG_THRESHOLD) {
      state.moved = true;
      setDragging(true);
    }
    if (state.moved) trackRef.current.scrollLeft = state.startLeft - delta;
  };

  const endDrag = () => {
    if (!drag.current.active) return;
    drag.current.active = false;
    setDragging(false);
  };

  // A drag that ends over a card must not also open it.
  const onClickCapture = (event) => {
    if (!drag.current.moved) return;
    drag.current.moved = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const titleId = `${id}-title`;

  return (
    <div className={styles.wrap} data-variant={variant} role="region" aria-roledescription="carousel" aria-labelledby={titleId}>
      <div className={styles.head}>
        <div className={styles.titles}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          {subtitle && <p className={styles.sub}>{subtitle}</p>}
        </div>
        <div className={styles.controls}>
          {seeMoreTo && (
            <SeeMoreButton to={seeMoreTo} label={seeMoreLabel}>
              {seeMoreText}
            </SeeMoreButton>
          )}
        </div>
      </div>

      <div className={styles.frame}>
        <ul
          ref={trackRef}
          className={`${styles.track} ${dragging ? styles.dragging : ""}`}
          data-start={edge.start}
          data-end={edge.end}
          onScroll={measure}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerLeave={endDrag}
          onPointerCancel={endDrag}
          onClickCapture={onClickCapture}
          aria-busy={busy}
          aria-labelledby={titleId}
        >
          {Children.map(children, (child, index) => (
            <li key={child?.key ?? index} className={styles.slide}>
              {child}
            </li>
          ))}
        </ul>
        <EdgeArrows atStart={edge.start} atEnd={edge.end} onPrev={page(-1)} onNext={page(1)} prevLabel={prevLabel} nextLabel={nextLabel} />
      </div>
    </div>
  );
}
