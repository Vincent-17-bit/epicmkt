import { useLayoutEffect, useRef, useState } from "react";
import { fulfilmentOf } from "@epicmkt/shared";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLocationDot, faPlaneDeparture, faTruckFast } from "@fortawesome/free-solid-svg-icons";
import { cancelMeasure, queueMeasure, watchSize } from "../lib/measureBatch.js";
import styles from "./FulfilmentIcons.module.css";

const ICONS = { delivery: faTruckFast, overseas: faPlaneDeparture, pickup: faLocationDot };

export const FULFILMENT_LABELS = {
  group: "Ways to get it",
  delivery: "Local dispatch",
  overseas: "Ships overseas",
  pickup: "Pickup",
  // The shorter words, used when the full ones do not fit
  deliveryShort: "Dispatch",
  overseasShort: "Overseas",
  pickupShort: "Pickup"
};

// How much of a way is drawn: 2 = icon and full words, 1 = icon and short word, 0 = icon only.
const FULL = 2;
const SHORT = 1;
const ICON = 0;

/**
 * Decide each way's level from the real widths. `widths[i]` is [icon only, short, full] for way i, `room` the row's width.
 * Every way is always drawn, so a buyer can always see every way to get the item. Going in order, each way gets the richest level
 * that still leaves every later way room for at least its icon, and never more than the way before it (so a card never shows
 * "Pickup" in words beside an overseas icon alone). Pure, so it can be tested without a browser.
 */
export function chooseLevels(widths, room, gap) {
  const n = widths.length;
  const levels = new Array(n).fill(ICON);
  if (!(room > 0)) return levels;
  let used = 0;
  for (let i = 0; i < n; i += 1) {
    let tail = 0;
    for (let j = i + 1; j < n; j += 1) tail += widths[j][ICON] + gap;
    const cap = i === 0 ? FULL : levels[i - 1];
    for (const level of [FULL, SHORT, ICON]) {
      if (level > cap) continue;
      const w = widths[i][level];
      if (used + w + tail <= room + 0.5 || level === ICON) {
        levels[i] = level;
        used += w + gap;
        break;
      }
    }
  }
  return levels;
}

/**
 * How a buyer can get an item, as a line under the store name: truck = local dispatch, plane = overseas, pin = pickup.
 * Every way is always shown. Each one spells out its words when its card has the room, shows a shorter word when it has less, and
 * falls back to its icon alone, measured in the browser against the card's real width. The full words of every way stay in the
 * page for screen readers and as a tooltip. Draws nothing when the shop's setting did not reach the card (see fulfilmentOf).
 */
export default function FulfilmentIcons({ business, item, labels = FULFILMENT_LABELS, className = "" }) {
  const ways = fulfilmentOf({ business, item });
  const text = { ...FULFILMENT_LABELS, ...labels };
  const rowRef = useRef(null);
  const probeRef = useRef(null);
  const [levels, setLevels] = useState(() => ways.map(() => ICON));
  const key = ways.join(" ");

  useLayoutEffect(() => {
    const row = rowRef.current;
    const probe = probeRef.current;
    if (!row || !probe) return undefined;
    const read = () => {
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      const widths = [...probe.children].map((r) => [...r.children].map((pill) => pill.getBoundingClientRect().width));
      return chooseLevels(widths.map(([icon, short, full]) => [icon, short, full]), row.clientWidth, gap);
    };
    const write = (next) => setLevels((prev) => (prev.length === next.length && prev.every((v, i) => v === next[i]) ? prev : next));
    const measure = () => queueMeasure(row, read, write);
    measure();
    const stop = watchSize(row, measure);
    return () => {
      cancelMeasure(row);
      stop();
    };
  }, [key, labels]);

  if (ways.length === 0) return null;
  const pill = (way, level, k) => (
    <span key={k} className={styles.way} data-way={way} data-level={level} title={text[way]}>
      <FontAwesomeIcon icon={ICONS[way]} aria-hidden="true" className={styles.glyph} />
      <span className={styles.label}>{level === SHORT ? text[`${way}Short`] : text[way]}</span>
    </span>
  );
  return (
    <span ref={rowRef} className={`${styles.row} ${className}`} role="group" aria-label={text.group} data-fulfilment={ways.join(" ")}>
      {ways.map((way, i) => pill(way, levels[i] ?? ICON, way))}
      {/* Off-screen copies at every size, only to be measured: they take no space and are hidden from everything else */}
      <span ref={probeRef} className={styles.probe} aria-hidden="true">
        {ways.map((way) => (
          <span key={way}>
            {[ICON, SHORT, FULL].map((level) => pill(way, level, level))}
          </span>
        ))}
      </span>
    </span>
  );
}
