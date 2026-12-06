/** A small seeded random list, so the lights and glitter sit in the same places on every render (and in tests). */
export function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
