import { describe, expect, it } from "vitest";
import { collageUrl, parseOrder } from "./collage.js";

describe("one preview for a whole order", () => {
  it("reads the items and their options from the link, in order", () => {
    expect(parseOrder("a~blue,b,c~red.l")).toEqual([{ id: "a", variant: "blue" }, { id: "b", variant: "" }, { id: "c", variant: "red.l" }]);
  });

  it("puts every photo in its own square", () => {
    const url = collageUrl("demo", ["items/one", "items/two", "items/three"]);
    expect(url).toContain("/c_pad,b_white,w_400,h_400/c_pad,g_north_west,b_white,w_800,h_800/");
    expect(url).toContain("l_items:two/c_pad,b_white,w_400,h_400/fl_layer_apply,g_north_west,x_400,y_0/");
    expect(url).toContain("l_items:three/c_pad,b_white,w_400,h_400/fl_layer_apply,g_north_west,x_0,y_400/");
    expect(url.endsWith("/items/one")).toBe(true);
  });

  it("leaves the usual preview when there is nothing to put together", () => {
    expect(collageUrl("demo", ["items/one", null])).toBeNull();
    expect(collageUrl("", ["items/one", "items/two"])).toBeNull();
  });
});
