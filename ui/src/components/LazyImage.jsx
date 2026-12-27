import { useCallback, useEffect, useRef, useState } from "react";
import { resizedUrl, srcSetFor } from "../lib/imageUrl.js";
import styles from "./LazyImage.module.css";

// The one way customers see a stored picture. It keeps the layout still and the page light:
//   - The frame reserves its space before the picture arrives (a fixed ratio, or the parent's box with `fill`), so
//     nothing jumps when the file lands.
//   - While the file loads, the frame shows the EpicMKT placeholder with a slow wave moving across it. The placeholder is
//     about 1 KB and is inlined into the CSS, so it never costs a request of its own.
//   - The picture is lazy: the browser only fetches it as it nears the screen. Pass `priority` for the one picture a
//     screen shows first (it loads straight away and is not faded).
//   - A smaller copy is requested when the host can resize (see lib/imageUrl.js), so a card never downloads a
//     multi-megabyte original.
//   - If the file fails, the placeholder stays, the wave stops, and the space does not collapse.
const DEFAULT_SIZES = "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw";

const ratioOf = (value) => {
  if (typeof value === "number") return value > 0 ? value : 1;
  const [w, h] = String(value).split("/").map((part) => parseFloat(part));
  return w > 0 && h > 0 ? w / h : 1;
};

export default function LazyImage({
  src,
  alt = "",
  className = "",
  frameClassName = "",
  ratio,
  fill = false,
  priority = false,
  width = 480,
  widths,
  sizes,
  onLoad,
  onError,
  ...rest
}) {
  const imgRef = useRef(null);
  const [state, setState] = useState("loading");

  // A picture already in the browser cache can finish before React attaches onLoad, so check once it is mounted.
  useEffect(() => {
    setState("loading");
    const el = imgRef.current;
    if (el?.complete && el.naturalWidth > 0) setState("loaded");
  }, [src]);

  const handleLoad = useCallback((e) => {
    setState("loaded");
    onLoad?.(e);
  }, [onLoad]);
  const handleError = useCallback((e) => {
    setState("error");
    onError?.(e);
  }, [onError]);

  const shape = fill ? null : ratio ?? (frameClassName ? null : "1 / 1");
  const frameStyle = shape ? { aspectRatio: shape } : undefined;
  const side = ratioOf(shape ?? "1 / 1");
  const attrs = { width, height: Math.max(1, Math.round(width / side)) };
  const set = src ? srcSetFor(src, widths) : undefined;
  const slot = sizes ?? DEFAULT_SIZES;

  return (
    <span className={`${styles.frame} ${fill ? styles.fill : ""} ${frameClassName}`} style={frameStyle} data-state={src ? state : "error"}>
      {src && (
        <img
          ref={imgRef}
          src={resizedUrl(src, width)}
          srcSet={set}
          sizes={set ? (priority ? slot : `auto, ${slot}`) : undefined}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          fetchpriority={priority ? "high" : undefined}
          decoding="async"
          draggable="false"
          width={attrs.width}
          height={attrs.height}
          className={`${styles.img} ${className}`}
          onLoad={handleLoad}
          onError={handleError}
          {...rest}
        />
      )}
    </span>
  );
}
