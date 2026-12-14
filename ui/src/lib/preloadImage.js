// Fetch a picture ahead of time, the way the <img> that will show it will ask for it.
//
// A hand-made `new Image().src = bigUrl` has two faults. It asks for one fixed width, while the real <img> picks its width from `srcset`
// and `sizes` and the screen's pixel density, so on a phone the early copy is often a larger file than the one shown and is never used.
// And nothing holds the Image object, so the browser can drop it mid-download (the request shows as "(canceled)") and the picture is
// fetched again when it is needed. This gives the preloading image the same srcset and sizes as the real one (the browser then picks the
// identical file), keeps it referenced until it finishes, asks once per file, and does nothing when the visitor has asked to save data
// or is on a slow connection.
const held = new Map(); // key -> Image, kept referenced until it finishes
const done = new Set();

const frugal = () => {
  const c = typeof navigator !== "undefined" ? navigator.connection : null;
  return Boolean(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType ?? "")));
};

export function preloadImage({ src, srcSet, sizes }) {
  if (typeof Image === "undefined" || !src || frugal()) return;
  const key = `${src}|${sizes ?? ""}`;
  if (done.has(key) || held.has(key)) return;
  const img = new Image();
  img.decoding = "async";
  if (srcSet) {
    if (sizes) img.sizes = sizes;
    img.srcset = srcSet;
  }
  held.set(key, img);
  img.onload = () => {
    held.delete(key);
    done.add(key);
  };
  img.onerror = () => held.delete(key);
  img.src = src;
}

export const _resetPreloads = () => {
  held.clear();
  done.clear();
};
