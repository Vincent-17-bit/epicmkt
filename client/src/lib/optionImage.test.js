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
