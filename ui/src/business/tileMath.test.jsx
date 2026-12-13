import { describe, expect, it } from "vitest";
import { TILE, tileUrl, tilesFor, worldPixel } from "./tileMath.js";

describe("tile maths", () => {
  it("puts the point at the middle of the box, so the pin is exactly on it", () => {
    for (const [w, h] of [[300, 120], [646, 282], [1000, 560], [320, 160]]) {
      const lat = -0.0917, lng = 34.768; // Kisumu
      const { x, y } = worldPixel(lat, lng, 16);
      const tiles = tilesFor(lat, lng, 16, w, h);
      const hit = tiles.find((t) => t.left <= w / 2 && w / 2 < t.left + TILE && t.top <= h / 2 && h / 2 < t.top + TILE);
      expect(hit).toBeTruthy();
      // the tile under the centre, at the point's offset inside it, lands on the centre
      expect(Math.abs(hit.left + (x - Math.floor(x / TILE) * TILE) - w / 2)).toBeLessThan(1.5);
      expect(Math.abs(hit.top + (y - Math.floor(y / TILE) * TILE) - h / 2)).toBeLessThan(1.5);
    }
  });
  it("covers every pixel of the box, with no gaps", () => {
    for (const [w, h] of [[300, 120], [646, 282], [1023, 777], [257, 257]]) {
      const tiles = tilesFor(-1.2921, 36.8219, 16, w, h);
      for (const [px, py] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1], [w / 2, h / 2], [w - 1, h / 2]]) {
        expect(tiles.some((t) => px >= t.left && px < t.left + TILE && py >= t.top && py < t.top + TILE), `${w}x${h} at ${px},${py}`).toBe(true);
      }
    }
  });
  it("uses a handful of tiles, not a fixed big grid", () => {
    expect(tilesFor(-1.29, 36.82, 16, 646, 282).length).toBeLessThanOrEqual(12);
    expect(tilesFor(-1.29, 36.82, 16, 320, 160).length).toBeLessThanOrEqual(6);
  });
  it("matches an independent calculation (Nairobi CBD, zoom 16)", () => {
    const t = tilesFor(-1.2864, 36.8172, 16, 256, 256).find((x) => x.left <= 128 && 128 < x.left + 256 && x.top <= 128 && 128 < x.top + 256);
    expect(tileUrl(t, 16)).toBe("https://tile.openstreetmap.org/16/39470/33002.png");
  });
  it("stays inside the world and returns nothing for a box with no size", () => {
    expect(tilesFor(84, 10, 3, 500, 500).every((t) => t.y >= 0 && t.y <= 7)).toBe(true);
    expect(tilesFor(1, 1, 16, 0, 100)).toEqual([]);
    expect(tilesFor(NaN, 1, 16, 100, 100)).toEqual([]);
  });
});
