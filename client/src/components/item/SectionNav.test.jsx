import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import SectionNav from "./SectionNav.jsx";

// jsdom lays nothing out: give the item's sections a height so the bar sees them.
const real = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get() { return this.id?.startsWith("item-") && !this.dataset.empty ? 200 : 0; } });
  Element.prototype.scrollIntoView = vi.fn();
});
afterAll(() => { if (real) Object.defineProperty(HTMLElement.prototype, "offsetHeight", real); });

const Page = () => (
  <>
    <SectionNav itemId="x" />
    <div id="item-overview">photos</div>
    <div id="item-store">shop</div>
    <div id="item-details">details</div>
    <div id="item-specs" data-empty="1" />
    <div id="item-similar">similar</div>
  </>
);
const flush = () => act(() => new Promise((r) => setTimeout(r, 30)));
const scrollTo = async (y) => {
  window.scrollY = y;
  fireEvent.scroll(window);
  await flush();
};

describe("section bar (C10)", () => {
  it("offers the sections that are on the page and not empty, in page order", async () => {
    render(<Page />);
    await flush();
    const links = screen.getAllByRole("link", { hidden: true }).map((a) => a.textContent);
    expect(links).toEqual(["Overview", "Details", "Similar products"]);
  });

  it("on a wide screen stays visible once past the top, even when scrolling up", async () => {
    const original = window.matchMedia;
    window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    render(<Page />);
    await flush();
    const bar = document.querySelector('nav[aria-label="Sections of this item"]');
    expect(bar).toHaveAttribute("aria-hidden", "true");
    await scrollTo(900);
    expect(bar).toHaveAttribute("data-visible");
    await scrollTo(700);
    expect(bar).toHaveAttribute("data-visible");
    await scrollTo(100);
    expect(bar).toHaveAttribute("aria-hidden", "true");
    window.matchMedia = original;
  });

  it("on a narrow screen slides in when scrolling down past the top, and hides at once when scrolling up", async () => {
    const original = window.matchMedia;
    window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    render(<Page />);
    await flush();
    const bar = document.querySelector('nav[aria-label="Sections of this item"]');
    expect(bar).toHaveAttribute("aria-hidden", "true");
    await scrollTo(100);
    await scrollTo(900);
    expect(bar).not.toHaveAttribute("aria-hidden");
    expect(bar).toHaveAttribute("data-visible");
    await scrollTo(700);
    expect(bar).toHaveAttribute("aria-hidden", "true");
    window.matchMedia = original;
  });

  it("offers at most five sections, however many are on the page", async () => {
    const ids = ["overview", "delivery", "store", "details", "specs", "recommend", "similar", "included", "images", "videos", "product-info", "brand", "compare"];
    render(
      <>
        <SectionNav itemId="x" />
        {ids.map((id) => <div key={id} id={`item-${id}`}>{id}</div>)}
      </>
    );
    await flush();
    const links = screen.getAllByRole("link", { hidden: true }).map((a) => a.textContent);
    expect(links).toEqual(["Overview", "Delivery", "Details", "Specifications", "Similar products"]);
  });

  it("a link takes the buyer into that section and marks it current", async () => {
    render(<Page />);
    await flush();
    await scrollTo(100);
    await scrollTo(900);
    fireEvent.click(screen.getByRole("link", { name: "Details" }));
    const store = document.getElementById("item-details");
    expect(store.scrollIntoView).toHaveBeenCalled();
    expect(document.activeElement).toBe(store);
    expect(screen.getByRole("link", { name: "Details" })).toHaveAttribute("aria-current", "true");
  });

  it("on a narrow screen offers fewer, shorter links", async () => {
    const original = window.matchMedia;
    window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    render(<Page />);
    await flush();
    window.matchMedia = original;
    const links = screen.getAllByRole("link", { hidden: true }).map((a) => a.textContent);
    expect(links).toEqual(["Overview", "Details", "Similar"]);
  });
});
