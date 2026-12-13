import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLocationDot } from "@fortawesome/free-solid-svg-icons";
import { isPreview } from "../preview.js";
import { mapSrc } from "./groupServices.js";
import { TILE, tileUrl, tilesFor } from "./tileMath.js";
import styles from "./ShopMap.module.css";

/**
 * The map of where a shop is: an OpenStreetMap view with our own pin on top, in a fixed-ratio box so nothing moves while
 * it loads. One component for the shop page (interactive) and the item page (a still picture: `interactive={false}` makes
 * it inert, so it takes no focus and cannot trap scrolling; the caller adds "View larger map" and the words for screen
 * readers). The map is only requested when the box comes near the screen.
 */
const STILL_ZOOM = 16;

// The still map: OpenStreetMap tiles laid out so the shop is exactly at the centre of whatever box this is, at any width. (The old version
// cropped OpenStreetMap's embedded page with offsets, which left a grey strip and a second marker whenever the box was not the shape it
// expected.) It measures its box, asks only for the tiles that box shows, and redraws if the box is resized.
function StillTiles({ lat, lng }) {
  const box = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const node = box.current;
    if (!node) return undefined;
    const measure = () => setSize((prev) => (prev.width === node.clientWidth && prev.height === node.clientHeight ? prev : { width: node.clientWidth, height: node.clientHeight }));
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, []);
  const tiles = tilesFor(lat, lng, STILL_ZOOM, size.width, size.height);
  return (
    <div ref={box} className={styles.tiles} data-testid="still-tiles">
      {tiles.map((t) => (
        <img key={`${t.x}/${t.y}/${t.left}`} src={tileUrl(t, STILL_ZOOM)} alt="" width={TILE} height={TILE} draggable="false" decoding="async" className={styles.tile} style={{ left: t.left, top: t.top }} />
      ))}
    </div>
  );
}

export default function ShopMap({ name, lat, lng, interactive = true, className = "", mode = "live" }) {
  const box = useRef(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const node = box.current;
    if (!node || near) return undefined;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return undefined;
    }
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "300px" });
    io.observe(node);
    return () => io.disconnect();
  }, [near]);
  return (
    <div ref={box} className={`${styles.map} ${interactive ? "" : styles.still} ${className}`} {...(interactive ? {} : { "aria-hidden": "true" })}>
      {near && !interactive && <StillTiles lat={lat} lng={lng} />}
      {near && interactive && (
        <iframe
          title={`Map showing ${name}`}
          src={mapSrc(lat, lng)}
          loading="lazy"
          referrerPolicy="no-referrer"
          className={styles.frame}
        />
      )}
      {!interactive && (
        <span className={styles.pin} aria-hidden="true">
          <FontAwesomeIcon icon={faLocationDot} />
        </span>
      )}
      {isPreview(mode) ? (
        <span className={styles.credit}>© OpenStreetMap</span>
      ) : (
        <a className={styles.credit} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" tabIndex={interactive ? undefined : -1}>
          © OpenStreetMap
        </a>
      )}
    </div>
  );
}
