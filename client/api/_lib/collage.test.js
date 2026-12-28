import { describe, expect, it } from "vitest";
import { MAX_PHOTOS, collageUrl, gridPositions, parseOrder } from "./collage.js";

describe("one preview for a whole order", () => {
  it("reads the items and their options from the link, in order", () => {
    expect(parseOrder("a~blue,b,c~red.l")).toEqual([{ id: "a", variant: "blue" }, { id: "b", variant: "" }, { id: "c", variant: "red.l" }]);
  });

  it("puts every photo in its own square", () => {
    const url = collageUrl("demo", ["items/one", "items/two", "items/three"]);
    expect(url).toContain("/c_pad,b_white,w_400,h_400/c_pad,g_north_west,b_white,w_800,h_800/");
    expect(url).toContain("l_items:two/c_pad,b_white,w_400,h_400/fl_layer_apply,g_north_west,x_400,y_0/");
    expect(url).toContain("l_items:three/c_pad,b_white,w_400,h_400/fl_layer_apply,g_north_west,x_200,y_400/");
    expect(url.endsWith("/items/one")).toBe(true);
  });

  it("leaves the usual preview when there is nothing to put together", () => {
    expect(collageUrl("demo", ["items/one", null])).toBeNull();
    expect(collageUrl("", ["items/one", "items/two"])).toBeNull();
  });

  it("lines up every count up to fifteen, with a short last row centred", () => {
    expect(MAX_PHOTOS).toBe(15);
    for (let n = 2; n <= MAX_PHOTOS; n += 1) {
      const { width, height, cells } = gridPositions(n);
      expect(cells).toHaveLength(n);
      expect(new Set(cells.map((c) => `${c.x},${c.y}`)).size).toBe(n);
      for (const y of new Set(cells.map((c) => c.y))) {
        const row = cells.filter((c) => c.y === y).map((c) => c.x);
        expect(Math.min(...row)).toBe(width - Math.max(...row) - 400);
      }
      expect(height).toBeLessThanOrEqual(width);
      expect(cells[0].y).toBe(0);
    }
    expect(gridPositions(5).cells[3]).toEqual({ x: 200, y: 400 });
  });

  it("reads the short form of an item id", () => {
    expect(parseOrder("EREREREREREREREREREREQ~blue")).toEqual([{ id: "11111111-1111-1111-1111-111111111111", variant: "blue" }]);
  });
});
