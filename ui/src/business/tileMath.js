// Map tiles laid out around one point, so a map fills its box exactly, at any size, with the point at the centre.
// Web-Mercator "slippy map" maths (the scheme OpenStreetMap's raster tiles use): at zoom z the world is 2^z x 2^z tiles of 256 px.
export const TILE = 256;

/** Pixel position of a point on the world map at zoom z. */
export function worldPixel(lat, lng, z) {
  const scale = TILE * 2 ** z;
  const sin = Math.sin((Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale
  };
}

/**
 * The tiles a width x height box needs when its centre is the point, and where each goes inside the box: [{ x, y, left, top }] with
 * left/top in px from the box's top-left corner (tiles may start before the corner and run past the far side; the box clips them).
 */
export function tilesFor(lat, lng, z, width, height) {
  if (![lat, lng, z, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return [];
  const { x, y } = worldPixel(lat, lng, z);
  const left = x - width / 2;
  const top = y - height / 2;
  const last = 2 ** z - 1;
  const tiles = [];
  for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height) / TILE); ty += 1) {
    if (ty < 0 || ty > last) continue;
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + width) / TILE); tx += 1) {
      const wrapped = ((tx % (last + 1)) + last + 1) % (last + 1); // across the antimeridian
      tiles.push({ x: wrapped, y: ty, left: Math.round(tx * TILE - left), top: Math.round(ty * TILE - top) });
    }
  }
  return tiles;
}

export const tileUrl = (t, z) => `https://tile.openstreetmap.org/${z}/${t.x}/${t.y}.png`;
