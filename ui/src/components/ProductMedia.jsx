import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowUpFromBracket, faChevronLeft, faChevronRight, faPlay, faXmark } from "@fortawesome/free-solid-svg-icons";
import { resizedUrl, srcSetFor } from "../lib/imageUrl.js";
import { preloadImage } from "../lib/preloadImage.js";
import { formatDuration, normalizeMedia } from "../lib/media.js";
import HoverZoom from "./HoverZoom.jsx";
import InlineVideo from "./InlineVideo.jsx";
import styles from "./ProductMedia.module.css";

// How many photo thumbnails the rail shows before the "N+" tile takes over.
const RAIL_PHOTOS = 5;
// The photo slides pick their width from the screen like every other picture: a phone fetches ~800 px, not the 1200 px a desktop needs.
const SLIDE_WIDTHS = [480, 800, 1200, 1600];
const SLIDE_SIZES = "(min-width: 1024px) 50vw, 100vw";
const VIEW_WIDTH = () => (typeof window !== "undefined" && window.devicePixelRatio >= 2 ? 1920 : 1600);
const ZOOM_WIDTH = () => (typeof window !== "undefined" && window.devicePixelRatio >= 2 ? 1920 : 1600);
const FOCUSABLE = 'a[href], button:not([disabled]), video[controls], [tabindex]:not([tabindex="-1"])';

export const PRODUCT_MEDIA_LABELS = {
  fullView: "Click to see full view",
  images: "Images",
  videos: "Videos",
  videosFor: "Videos for this product",
  close: "Close",
  share: "Share",
  previous: "Previous image",
  next: "Next image",
  photo: "Photo {n} of {total}",
  morePhotos: "{n} more photos",
  videoCount: "{n} videos",
  videoCountOne: "1 video",
  viewer: "{name}: photos and videos",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  zoomHint: "Move to look around. Click to see the whole photo.",
  popOut: "Play in a small window",
  nextVideo: "Next video",
  enlargeVideo: "Enlarge video",
  videoError: "This video could not be loaded."
};
const fill = (text, values) => Object.entries(values).reduce((out, [k, v]) => out.replace(`{${k}}`, String(v)), text);

/**
 * The item's pictures and videos the way big marketplaces show them: a vertical rail of thumbnails beside a large photo,
 * an "N+" tile for the rest of the photos, an "N VIDEOS" tile, and "Click to see full view", which opens a viewer with
 * VIDEOS and IMAGES tabs. On phones the photo swipes and the rail sits underneath.
 *   media: [{ id, kind: "image" | "video", url, poster?, caption?, duration?, by? }]   (or images / videos)
 *   peek: a photo id shown only while the pointer rests on its option; the photo that was showing returns when it is null.
 *   focus: { id, n }: show that photo (a picked colour jumps to its photo); n changes on every pick.
 *   variantLabel: "Colour: Black", shown in the viewer under the item's name.
 *   zoom: hover zoom beside the photo on desktop. false turns it off; an object sets scale, width, height, lensColor, lensOpacity,
 *     borderColor, background (see HOVER_ZOOM_DEFAULTS).
 */
export default function ProductMedia({ media, images, videos, name = "", labels, focus = null, peek = null, variantLabel = "", zoom = null, className = "", onShare = null }) {
  const text = { ...PRODUCT_MEDIA_LABELS, ...labels };
  const list = useMemo(() => normalizeMedia(media ? { media } : { images, videos }), [media, images, videos]);
  const photos = useMemo(() => list.filter((m) => m.kind === "image"), [list]);
  const clips = useMemo(() => list.filter((m) => m.kind === "video"), [list]);
  const [active, setActive] = useState(0);
  const [viewer, setViewer] = useState(null); // { tab: "images" | "videos", index, at? }
  const [inline, setInline] = useState(null); // index of the clip playing in the stage, or null
  const [started, setStarted] = useState(false);
  const [clipAt, setClipAt] = useState(0);
  const trackRef = useRef(null);
  const before = useRef(null);
  const openerRef = useRef(null);
  const index = Math.min(active, Math.max(photos.length - 1, 0));

  useEffect(() => {
    if (!focus?.id) return;
    const at = photos.findIndex((p) => p.id === focus.id);
    if (at >= 0) {
      before.current = null;
      show(at);
    }
  }, [focus?.id, focus?.n]);

  useEffect(() => {
    if (peek) {
      const at = photos.findIndex((p) => p.id === peek);
      if (at < 0) return;
      if (before.current === null) before.current = index;
      show(at);
    } else if (before.current !== null) {
      const back = before.current;
      before.current = null;
      show(back);
    }
  }, [peek]);

  const show = (n) => {
    setInline(null);
    const next = Math.min(Math.max(n, 0), photos.length - 1);
    setActive(next);
    const track = trackRef.current;
    if (track?.clientWidth) track.scrollTo?.({ left: next * track.clientWidth, behavior: "instant" });
  };
  const play = (n) => {
    setStarted(true);
    setClipAt(n);
    setInline(n);
  };
  const open = (tab, at, event) => {
    openerRef.current = event?.currentTarget ?? null;
    setViewer({ tab, index: at });
  };
  const onTrackScroll = () => {
    const track = trackRef.current;
    if (track?.clientWidth) setActive(Math.round(track.scrollLeft / track.clientWidth));
  };

  // Top right of the photo, as the big marketplaces put it. It stays there while a video plays.
  const shareButton = onShare && (
    <button type="button" className={styles.share} onClick={onShare} aria-label={text.share} title={text.share} data-no-zoom="">
      <FontAwesomeIcon icon={faArrowUpFromBracket} aria-hidden="true" />
    </button>
  );

  // No photos and no videos: no gallery at all, as before (the page closes up around it).
  if (!list.length) return null;

  const railPhotos = photos.length > RAIL_PHOTOS + 1 ? photos.slice(0, RAIL_PHOTOS) : photos;
  const rest = photos.length - railPhotos.length;

  return (
    <div className={`${styles.wrap} ${className}`}>
      <div className={styles.rail} role="list" aria-label={text.images}>
        {railPhotos.map((p, i) => (
          <div role="listitem" key={p.id}>
            <button
              type="button"
              className={styles.thumb}
              aria-current={inline === null && i === index ? "true" : undefined}
              aria-label={fill(text.photo, { n: i + 1, total: photos.length })}
              onMouseEnter={() => show(i)}
              onFocus={() => show(i)}
              onClick={() => show(i)}
            >
              <img src={resizedUrl(p.url, 160)} alt="" loading="lazy" decoding="async" />
            </button>
          </div>
        ))}
        {rest > 0 && (
          <div role="listitem">
            <button type="button" className={`${styles.thumb} ${styles.moreTile}`} aria-label={fill(text.morePhotos, { n: rest })} onClick={(e) => open("images", RAIL_PHOTOS, e)}>
              <img src={resizedUrl(photos[RAIL_PHOTOS].url, 160)} alt="" loading="lazy" decoding="async" />
              <span className={styles.moreCount} aria-hidden="true">{rest}+</span>
            </button>
          </div>
        )}
        {clips.length > 0 && (
          <div role="listitem" className={styles.videoTileWrap}>
            <button type="button" className={`${styles.thumb} ${styles.videoTile}`} aria-label={clips.length === 1 ? text.videoCountOne : fill(text.videoCount, { n: clips.length })} onClick={() => play(0)}>
              {clips[0].poster ? <img src={resizedUrl(clips[0].poster, 160)} alt="" loading="lazy" decoding="async" /> : <span className={styles.videoBlank} />}
              <span className={styles.play} aria-hidden="true"><FontAwesomeIcon icon={faPlay} /></span>
            </button>
            <span className={styles.videoCount} aria-hidden="true">{clips.length === 1 ? text.videoCountOne : fill(text.videoCount, { n: clips.length })}</span>
          </div>
        )}
      </div>

      <div className={styles.stageCol}>
        {photos.length > 0 ? (
          <div className={styles.stage} data-share={onShare ? "" : undefined}>
            {shareButton}
            {started && clips.length > 0 && (
              <InlineVideo
                clip={clips[Math.min(clipAt, clips.length - 1)]}
                visible={inline !== null}
                hasNext={clips.length > 1}
                onNext={() => play((clipAt + 1) % clips.length)}
                onEnlarge={(at, playing) => setViewer({ tab: "videos", index: clipAt, at, playing })}
                text={text}
              />
            )}
            <div ref={trackRef} className={styles.track} onScroll={onTrackScroll}>
              {photos.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  className={styles.slide}
                  tabIndex={i === index ? 0 : -1}
                  aria-hidden={i === index ? undefined : true}
                  aria-label={`${text.fullView}: ${fill(text.photo, { n: i + 1, total: photos.length })}`}
                  onClick={(e) => open("images", i, e)}
                >
                  <img src={resizedUrl(p.url, 1200)} srcSet={srcSetFor(p.url, SLIDE_WIDTHS)} sizes={srcSetFor(p.url, SLIDE_WIDTHS) ? SLIDE_SIZES : undefined} alt={p.caption || name} loading={i === 0 ? "eager" : "lazy"} fetchpriority={i === 0 ? "high" : undefined} decoding="async" />
                </button>
              ))}
            </div>
            {zoom !== false && inline === null && <HoverZoom src={resizedUrl(photos[index].url, ZOOM_WIDTH())} fallback={photos[index].url} options={zoom} />}
            {photos.length > 1 && (
              <span className={styles.counter} aria-hidden="true">
                {index + 1} / {photos.length}
              </span>
            )}
          </div>
        ) : (
          <div className={styles.stage} data-share={onShare ? "" : undefined}>
            {shareButton}
            {started && (
              <InlineVideo
                clip={clips[Math.min(clipAt, clips.length - 1)]}
                visible={inline !== null}
                hasNext={clips.length > 1}
                onNext={() => play((clipAt + 1) % clips.length)}
                onEnlarge={(at, playing) => setViewer({ tab: "videos", index: clipAt, at, playing })}
                text={text}
              />
            )}
            <button type="button" className={styles.stageButton} onClick={() => play(0)} aria-label={text.videos}>
              {clips[0].poster && <img src={clips[0].poster} alt="" />}
              <span className={styles.bigPlay} aria-hidden="true"><FontAwesomeIcon icon={faPlay} /></span>
            </button>
          </div>
        )}
        <button type="button" className={styles.fullView} onClick={(e) => open(photos.length ? "images" : "videos", photos.length ? index : 0, e)}>
          {text.fullView}
        </button>
      </div>

      {viewer && (
        <MediaViewer
          name={name}
          variantLabel={variantLabel}
          photos={photos}
          clips={clips}
          start={viewer}
          text={text}
          // The full view closes first, so the share sheet is never under it and keeps the keyboard focus.
          onShare={onShare && ((at) => {
            setViewer(null);
            if (Number.isInteger(at)) show(at);
            onShare();
          })}
          onClose={(at) => {
            setViewer(null);
            if (Number.isInteger(at)) show(at);
            requestAnimationFrame(() => openerRef.current?.focus?.());
          }}
        />
      )}
    </div>
  );
}

/** The full view: VIDEOS and IMAGES tabs over a dimmed page. Esc, the close button or a click outside closes it. */
export function MediaViewer({ name, variantLabel, photos, clips, start, text, onClose, onShare = null }) {
  const uid = useId();
  const panelRef = useRef(null);
  const [tab, setTab] = useState(start.tab === "videos" && clips.length ? "videos" : photos.length ? "images" : "videos");
  const [photo, setPhoto] = useState(start.tab === "images" ? Math.min(start.index, photos.length - 1) : 0);
  // Fetch the pictures either side ahead of time, so an arrow fades straight to a loaded photo.
  useEffect(() => {
    if (typeof Image === "undefined" || photos.length < 2) return;
    [1, photos.length - 1].forEach((d) => {
      const near = photos[(photo + d) % photos.length];
      if (near) preloadImage({ src: resizedUrl(near.url, 1200) });
    });
  }, [photo, photos]);
  const [clip, setClip] = useState(start.tab === "videos" ? Math.min(start.index, clips.length - 1) : 0);
  const [zoom, setZoom] = useState(null);
  const close = () => onClose(tab === "images" ? photo : undefined);

  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector(`[aria-selected="true"]`)?.focus();
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key === "Tab") {
        const nodes = [...(panelRef.current?.querySelectorAll(FOCUSABLE) ?? [])].filter((n) => n.getClientRects().length);
        if (!nodes.length) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
        return;
      }
      // Arrow keys on the tabs switch tabs (onTabKey); inside a video or a field they belong to that control.
      const inField = /^(VIDEO|INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName ?? "") || document.activeElement?.getAttribute("role") === "tab";
      if (tab === "images" && !inField && (event.key === "ArrowRight" || event.key === "ArrowLeft")) {
        event.preventDefault();
        setZoom(null);
        setPhoto((p) => (p + (event.key === "ArrowRight" ? 1 : -1) + photos.length) % photos.length);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const tabs = [...(clips.length ? [["videos", text.videos]] : []), ...(photos.length ? [["images", text.images]] : [])];
  const onTabKey = (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const at = tabs.findIndex(([id]) => id === tab);
    const next = tabs[(at + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length][0];
    setTab(next);
    requestAnimationFrame(() => document.getElementById(`${uid}-tab-${next}`)?.focus());
  };
  const current = photos[photo];
  const video = clips[clip];

  const [sharp, setSharp] = useState(() => new Set());
  const sharpUrl = (p) => resizedUrl(p.url, VIEW_WIDTH());
  const markSharp = (url) => setSharp((prev) => (prev.has(url) ? prev : new Set(prev).add(url)));
  useEffect(() => {
    if (!current) return undefined;
    const url = sharpUrl(current);
    if (sharp.has(url)) return undefined;
    let alive = true;
    const img = new Image();
    img.decoding = "async";
    img.onload = () => alive && markSharp(url);
    img.src = url;
    return () => {
      alive = false;
    };
  }, [current?.url, sharp]);
  useEffect(() => {
    if (!current || !sharp.has(sharpUrl(current)) || photos.length < 2) return undefined;
    const next = [photos[(photo + 1) % photos.length], photos[(photo - 1 + photos.length) % photos.length]];
    const warm = next.map((p) => {
      const img = new Image();
      img.decoding = "async";
      img.fetchPriority = "low";
      img.src = sharpUrl(p);
      return img;
    });
    return () => warm.forEach((img) => { img.src = ""; });
  }, [photo, sharp]);

  const openedAt = useRef(Date.now());
  const spot = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - box.left) / box.width) * 100, y: ((event.clientY - box.top) / box.height) * 100 };
  };
  const toggleZoom = (event) => {
    if (Date.now() - openedAt.current < 400) return;
    setZoom(zoom ? null : spot(event));
  };
  const lookAround = (event) => {
    if (zoom) setZoom(spot(event));
  };

  return createPortal(
    <div className={styles.scrim} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div ref={panelRef} className={styles.viewer} role="dialog" aria-modal="true" aria-label={fill(text.viewer, { name })}>
        <div className={styles.viewerHead}>
          <div role="tablist" aria-label={fill(text.viewer, { name })} className={styles.tabs} onKeyDown={onTabKey}>
            {tabs.map(([id, label]) => (
              <button
                key={id}
                id={`${uid}-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={tab === id}
                aria-controls={`${uid}-panel-${id}`}
                tabIndex={tab === id ? 0 : -1}
                className={styles.tab}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {onShare && (
            <button type="button" className={`${styles.close} ${styles.viewerShare}`} onClick={() => onShare(tab === "images" ? photo : undefined)} aria-label={text.share}>
              <FontAwesomeIcon icon={faArrowUpFromBracket} aria-hidden="true" />
            </button>
          )}
          <button type="button" className={styles.close} onClick={close} aria-label={text.close}>
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
          </button>
        </div>

        {tab === "images" && current && (
          <div id={`${uid}-panel-images`} role="tabpanel" aria-labelledby={`${uid}-tab-images`} className={styles.viewerBody}>
            <div className={styles.viewerMain}>
              <button type="button" className={styles.zoomBox} data-zoomed={zoom ? "" : undefined} onClick={toggleZoom} onPointerMove={lookAround} onPointerLeave={() => setZoom(null)} aria-label={zoom ? text.zoomOut : text.zoomIn}>
                <img
                  key={current.id}
                  src={sharp.has(sharpUrl(current)) ? sharpUrl(current) : resizedUrl(current.url, 1200)}
                  alt={current.caption || name}
                  style={zoom ? { transform: "scale(2)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
                />
              </button>
              {photos.length > 1 && (
                <>
                  <button type="button" className={`${styles.nav} ${styles.prev}`} aria-label={text.previous} onClick={() => { setZoom(null); setPhoto((p) => (p - 1 + photos.length) % photos.length); }}>
                    <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
                  </button>
                  <button type="button" className={`${styles.nav} ${styles.next}`} aria-label={text.next} onClick={() => { setZoom(null); setPhoto((p) => (p + 1) % photos.length); }}>
                    <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
                  </button>
                </>
              )}
              {zoom && <p className={styles.zoomHint}>{text.zoomHint}</p>}
              <p className={styles.caption} aria-live="polite">
                {fill(text.photo, { n: photo + 1, total: photos.length })}
                {current.caption ? ` · ${current.caption}` : ""}
              </p>
            </div>
            <aside className={styles.viewerSide}>
              <h2 className={styles.viewerName}>{name}</h2>
              {variantLabel && <p className={styles.variant}>{variantLabel}</p>}
              <div className={styles.grid}>
                {photos.map((p, i) => (
                  <button key={p.id} type="button" className={styles.gridThumb} aria-current={i === photo ? "true" : undefined} aria-label={fill(text.photo, { n: i + 1, total: photos.length })} onClick={() => { setZoom(null); setPhoto(i); }}>
                    <img src={resizedUrl(p.url, 200)} alt="" loading="lazy" decoding="async" fetchpriority="low" />
                  </button>
                ))}
              </div>
            </aside>
          </div>
        )}

        {tab === "videos" && video && (
          <div id={`${uid}-panel-videos`} role="tabpanel" aria-labelledby={`${uid}-tab-videos`} className={styles.viewerBody}>
            <div className={styles.viewerMain}>
              <div className={styles.player}>
                <video key={video.id} src={video.url} poster={video.poster} controls autoPlay={start.playing !== false} playsInline preload="auto" className={styles.video} onLoadedMetadata={(e) => { if (start.at > 0 && clip === start.index) e.currentTarget.currentTime = start.at; }} />
              </div>
              <div className={styles.videoMeta}>
                <h2 className={styles.videoTitle}>{video.caption || name}</h2>
                {video.by && <p className={styles.videoBy}>{video.by}</p>}
              </div>
            </div>
            <aside className={styles.viewerSide}>
              <h2 className={styles.listTitle}>{text.videosFor}</h2>
              <ul className={styles.videoList}>
                {clips.map((c, i) => (
                  <li key={c.id}>
                    <button type="button" className={styles.videoItem} aria-current={i === clip ? "true" : undefined} onClick={() => setClip(i)}>
                      <span className={styles.videoThumb}>
                        {c.poster ? <img src={resizedUrl(c.poster, 240)} alt="" loading="lazy" decoding="async" /> : <span className={styles.videoBlank} />}
                        <span className={styles.play} aria-hidden="true"><FontAwesomeIcon icon={faPlay} /></span>
                        {c.duration && <span className={styles.duration}>{formatDuration(c.duration)}</span>}
                      </span>
                      <span className={styles.videoText}>
                        <span className={styles.videoItemTitle}>{c.caption || name}</span>
                        {c.by && <span className={styles.videoItemBy}>{c.by}</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
