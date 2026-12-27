import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import LazyImage from "./LazyImage.jsx";

const img = (props) => render(<LazyImage src="https://x.test/a.jpg" {...props} />).container.querySelector("img");

describe("LazyImage always gives the browser a size", () => {
  it("sets width and height from the ratio", () => {
    const el = img({ width: 480, ratio: "4 / 3" });
    expect(el.getAttribute("width")).toBe("480");
    expect(el.getAttribute("height")).toBe("360");
  });
  it("defaults to a square and reserves the frame", () => {
    const { container } = render(<LazyImage src="https://x.test/a.jpg" width={96} />);
    expect(container.querySelector("img").getAttribute("height")).toBe("96");
    expect(container.firstChild.style.aspectRatio).toBe("1 / 1");
  });
  it("sets both attributes on a fill image too", () => {
    const el = img({ fill: true, width: 240 });
    expect(el.getAttribute("width")).toBe("240");
    expect(el.getAttribute("height")).toBe("240");
  });
  it("passes the slot's own sizes through", () => {
    const el = img({ src: "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:eco,c_limit,w_480/a/b.jpg", sizes: "44px", widths: [96, 160] });
    expect(el.getAttribute("sizes")).toBe("auto, 44px");
  });
  it("is already lazy and sized when the picture address is set", () => {
    const order = [];
    const original = Element.prototype.setAttribute;
    const spy = vi.spyOn(Element.prototype, "setAttribute").mockImplementation(function (name, value) {
      if (this.tagName === "IMG") order.push(name.toLowerCase());
      return original.call(this, name, value);
    });
    img({ src: "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:eco,c_limit,w_480/a/b.jpg" });
    spy.mockRestore();
    for (const address of ["src", "srcset"]) {
      expect(order.indexOf("loading")).toBeLessThan(order.indexOf(address));
      expect(order.indexOf("sizes")).toBeLessThan(order.indexOf(address));
    }
  });
  it("can size from the given slot alone", () => {
    const el = img({ src: "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:eco,c_limit,w_480/a/b.jpg", sizes: "60vw", autoSize: false });
    expect(el.getAttribute("sizes")).toBe("60vw");
  });
});
