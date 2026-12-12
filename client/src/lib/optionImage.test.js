import { describe, expect, it } from "vitest";
import { optionImageUrl } from "./optionImage.js";

const item = {
  options: [{ key: "colour", label: "Colour", values: [
    { id: "black", label: "Black", mediaId: "p-black" },
    { id: "blue", label: "Blue", mediaId: "p-blue" },
    { id: "red", label: "Red" }
  ] }],
  optionVariants: [],
  images: [
    { id: "p-blue", url: "https://img/blue.jpg" },
    { id: "p-black", url: "https://img/black.jpg" }
  ]
};

describe("optionImageUrl", () => {
  it("returns the photo linked to the saved option, not the cover", () => {
    expect(optionImageUrl(item, "black")).toBe("https://img/black.jpg");
    expect(optionImageUrl(item, "blue")).toBe("https://img/blue.jpg");
  });
  it("is null when the option has no photo, the param is unknown or there are no options", () => {
    expect(optionImageUrl(item, "red")).toBeNull();
    expect(optionImageUrl(item, "green")).toBeNull();
    expect(optionImageUrl(item, "")).toBeNull();
    expect(optionImageUrl({ images: item.images }, "black")).toBeNull();
    expect(optionImageUrl(null, "black")).toBeNull();
  });
  it("is null when the linked photo is missing from the item", () => {
    expect(optionImageUrl({ ...item, images: [] }, "black")).toBeNull();
  });
});

describe("optionImageUrl with two option types", () => {
  const drink = {
    options: [
      { key: "size", label: "Size", values: [{ id: "350", label: "350ml", mediaId: "p-350" }, { id: "500", label: "500ml", mediaId: "p-500" }] },
      { key: "type", label: "Type", values: [{ id: "classic", label: "Classic" }, { id: "zero", label: "Sugar free" }] }
    ],
    optionVariants: [
      { id: "v1", choice: { size: "350", type: "classic" }, mediaIds: ["p-350-classic"] },
      { id: "v2", choice: { size: "350", type: "zero" }, mediaIds: ["p-350-zero"] },
      { id: "v3", choice: { size: "500", type: "zero" }, mediaIds: [] }
    ],
    images: ["p-350", "p-500", "p-350-classic", "p-350-zero"].map((id) => ({ id, url: `https://img/${id}.jpg` }))
  };
  it("prefers the photo of the exact combination", () => {
    expect(optionImageUrl(drink, "350.zero")).toBe("https://img/p-350-zero.jpg");
    expect(optionImageUrl(drink, "350.classic")).toBe("https://img/p-350-classic.jpg");
  });
  it("falls back to the size photo when the combination has none", () => {
    expect(optionImageUrl(drink, "500.zero")).toBe("https://img/p-500.jpg");
  });
});
