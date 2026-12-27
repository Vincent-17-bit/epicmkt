import { describe, expect, it } from "vitest";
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
});
