import { describe, expect, it } from "vitest";
import { buildMeta, headTags, variantImagePath } from "./meta.js";

const options = {
  options: [
    { key: "type", label: "Type", values: [{ id: "classic", label: "Classic", mediaId: "m1" }, { id: "free", label: "Sugarfree", mediaId: "m2" }] },
    { key: "size", label: "Size", values: [{ id: "s", label: "250 ml" }, { id: "l", label: "500 ml" }] }
  ],
  optionVariants: []
};
const media = [{ id: "m1", kind: "image", path: "items/classic" }, { id: "m2", kind: "image", path: "items/free" }];

describe("the photo a chat draws", () => {
  it("is the chosen option's, even when not every option is named", () => {
    expect(variantImagePath({ options, param: "free.", media })).toBe("items/free");
    expect(variantImagePath({ options, param: "free.l", media })).toBe("items/free");
    expect(variantImagePath({ options, param: "", media })).toBeNull();
  });

  it("is a small square JPEG with a short line under it", () => {
    const item = { id: "i1", name: "Energy drink", price: 200, price_type: "fixed", image_paths: ["https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_1200/items/classic"] };
    const meta = buildMeta({ origin: "https://x.example", business: { slug: "duka", name: "Duka" }, item });
    expect(meta.image).toBe("https://res.cloudinary.com/demo/image/upload/f_jpg,q_auto:good,c_pad,b_white,w_300,h_300/items/classic");
    expect(headTags(meta)).toContain('property="og:description" content="KES 200 · Duka"');
    expect(headTags(meta)).toContain('property="og:title" content="Energy drink"');
  });
});

describe("the price under the photo", () => {
  it("is the chosen option's own, or its sale price", async () => {
    const { variantPrice } = await import("./meta.js");
    const data = { options: options.options.slice(0, 1), optionVariants: [{ choice: { type: "free" }, price: 250, salePrice: 220 }, { choice: { type: "classic" }, price: 200, salePrice: null }] };
    expect(variantPrice({ options: data, param: "free" })).toBe(220);
    expect(variantPrice({ options: data, param: "classic" })).toBe(200);
    expect(variantPrice({ options: data, param: "" })).toBeNull();
  });
});
