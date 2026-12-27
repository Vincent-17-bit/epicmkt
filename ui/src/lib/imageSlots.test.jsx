import { describe, expect, it } from "vitest";
import { IMAGE_WIDTHS } from "@epicmkt/shared";
import { srcSetFor } from "./imageUrl.js";
import { LOGO_WIDTHS, TILE_WIDTHS } from "./imageSlots.js";

const cloud = "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:eco,c_limit,w_480/shop/photo.jpg";

describe("image slot ladders", () => {
  it("offer every tile width, smallest first, whatever the upload's own size", () => {
    const set = srcSetFor(cloud, TILE_WIDTHS).split(", ");
    expect(set.map((entry) => Number(entry.split(" ")[1].slice(0, -1)))).toEqual(TILE_WIDTHS);
    expect(TILE_WIDTHS).toEqual([...TILE_WIDTHS].sort((a, b) => a - b));
    set.forEach((entry, i) => expect(entry).toContain(`w_${TILE_WIDTHS[i]}`));
  });

  it("only asks for widths the image host is set up to serve", () => {
    [...TILE_WIDTHS, ...LOGO_WIDTHS].forEach((w) => expect(IMAGE_WIDTHS).toContain(w));
  });

  it("never offers a logo more than 240 px", () => {
    expect(Math.max(...LOGO_WIDTHS)).toBe(240);
  });

  it("keeps steps between widths small enough that no phone downloads more than about 1.5x what it shows", () => {
    TILE_WIDTHS.slice(1).forEach((w, i) => expect(w / TILE_WIDTHS[i]).toBeLessThanOrEqual(1.5));
  });

  it("leaves a picture from an unknown host alone", () => {
    expect(srcSetFor("https://example.com/a.jpg", TILE_WIDTHS)).toBeUndefined();
  });
});
