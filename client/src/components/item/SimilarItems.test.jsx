import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import SimilarItems from "./SimilarItems.jsx";

const mocks = vi.hoisted(() => ({ getSimilar: vi.fn() }));
const logEvent = vi.hoisted(() => vi.fn());
vi.mock("../../api/index.js", () => ({ logEvent, items: mocks }));

const pricing = (regular, sale) => ({ regularPrice: regular, salePrice: sale, savings: regular - sale, discountPercent: Math.round(((regular - sale) / regular) * 100), unit: null, variants: [] });
const similar = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: `s${i}`,
    name: `Other ${i}`,
    imageUrl: "b.png",
    availability: "available",
    pricing: i === 0 ? pricing(1000, 800) : pricing(500, 500),
    business: { id: `b${i}`, slug: `shop-${i}`, name: `Shop ${i}`, verified: i === 1 }
  }));

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;
const mount = (props = {}) =>
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Routes>
          <Route path="*" element={<><SimilarItems itemId="cur" businessId="b-cur" {...props} /><Where /></>} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>
  );

beforeEach(() => {
  mocks.getSimilar.mockReset();
  logEvent.mockReset();
});

describe("SimilarItems", () => {
  it("shows skeletons while loading, then cards with name, price and store", async () => {
    mocks.getSimilar.mockResolvedValue(similar(3));
    const { container } = mount();
    expect(container.querySelector("[aria-busy='true']")).not.toBeNull();
    expect(await screen.findByRole("heading", { name: "Similar products" })).toBeInTheDocument();
    expect(await screen.findByText("Other 0")).toBeInTheDocument();
    expect(screen.getByText("Shop 2")).toBeInTheDocument();
    // The card prints a small "KES" before the amount, so the price is read from the card's text.
    expect(screen.getByRole("link", { name: /Other 0/ }).closest("div")).toHaveTextContent(/KES\s?800/);
    expect(mocks.getSimilar).toHaveBeenCalledWith("cur", expect.objectContaining({ limit: 24, seed: expect.any(String) }));
  });

  it("renders nothing on failure or when empty", async () => {
    for (const answer of [[], null]) {
      mocks.getSimilar.mockResolvedValue(answer);
      const { container, unmount } = mount();
      await waitFor(() => expect(container.querySelector("[aria-busy='true']")).toBeNull());
      expect(screen.queryByRole("heading", { name: "Similar products" })).toBeNull();
      unmount();
    }
    mocks.getSimilar.mockRejectedValue(new Error("down"));
    mount();
    await waitFor(() => expect(mocks.getSimilar).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Similar products" })).toBeNull());
  });

  it("one similar item is enough to show the row (two stores, one muffin each)", async () => {
    mocks.getSimilar.mockResolvedValue(similar(1));
    mount();
    expect(await screen.findByRole("link", { name: /Other 0/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Similar products" })).toBeInTheDocument();
  });

  it("each card links to the item in its own store, and names the store under the price", async () => {
    mocks.getSimilar.mockResolvedValue(similar(3));
    mount();
    const link = await screen.findByRole("link", { name: /Other 1/ });
    expect(link).toHaveAttribute("href", "/b/shop-1/i/s1");
    expect(link.closest("article")).toHaveTextContent("Shop 1");
    expect(screen.getByText("-20%")).toBeInTheDocument();
    expect(screen.getByText(/KES\s?1,000/).tagName).toBe("S");
  });

  it("asks with the same seed for the whole visit, so the order does not change under the visitor", async () => {
    mocks.getSimilar.mockResolvedValue(similar(3));
    const { unmount } = mount();
    await screen.findByText("Other 0");
    const first = mocks.getSimilar.mock.calls[0][1].seed;
    unmount();
    mount();
    await screen.findByText("Other 0");
    expect(mocks.getSimilar.mock.calls.at(-1)?.[1].seed ?? first).toBe(first);
  });

  it("counts the click without stopping the link", async () => {
    mocks.getSimilar.mockResolvedValue(similar(3));
    mount();
    await userEvent.click(await screen.findByRole("link", { name: /Other 1/ }));
    expect(screen.getByTestId("where")).toHaveTextContent("/b/shop-1/i/s1");
    expect(logEvent).toHaveBeenCalledWith("similar_item_click", { businessId: "b-cur", itemId: "cur", targetItemId: "s1", targetBusinessId: "b1", position: 2 });
  });

  it("has arrows that page the row and says which page it is on", async () => {
    mocks.getSimilar.mockResolvedValue(similar(6));
    mount();
    await screen.findByText("Other 0");
    expect(screen.queryByRole("button", { name: "Next page of Similar products" })).toBeNull();
    const row = document.querySelector("[data-similar] ul");
    Object.defineProperties(row, { scrollWidth: { value: 2000, configurable: true }, clientWidth: { value: 400, configurable: true } });
    row.scrollBy = vi.fn();
    row.dispatchEvent(new Event("scroll"));
    const next = await screen.findByRole("button", { name: "Next page of Similar products" });
    expect(screen.getByRole("button", { name: "Previous page of Similar products" })).toBeDisabled();
    await waitFor(() => expect(next).toBeEnabled());
    expect(screen.getByText("Page 1 of 5")).toBeInTheDocument();
    await userEvent.click(next);
    expect(row.scrollBy).toHaveBeenCalledWith({ left: 400, behavior: "smooth" });
    Object.defineProperty(row, "scrollLeft", { value: 800, configurable: true });
    row.dispatchEvent(new Event("scroll"));
    expect(await screen.findByText("Page 3 of 5")).toBeInTheDocument();
  });

  it("drops rows that cannot be opened", async () => {
    mocks.getSimilar.mockResolvedValue([...similar(2), { id: "x", name: "No store", availability: "available" }]);
    mount();
    await screen.findByText("Other 0");
    expect(screen.queryByText("No store")).toBeNull();
  });

  it("says why the items are here, but only for a product the vocabulary knows", async () => {
    mocks.getSimilar.mockResolvedValue(similar(3));
    const { unmount } = mount({ name: "Brown Bread 400g" });
    expect(await screen.findByText("Other stores selling bread")).toBeInTheDocument();
    unmount();
    mount({ name: "Zork Blip A15", brand: "Zork" });
    await screen.findByText("Other 0");
    expect(screen.queryByText(/Other stores selling/)).toBeNull();
  });

  it("passes an abort signal that fires when the visitor moves on", async () => {
    let signal;
    mocks.getSimilar.mockImplementation((_id, opts) => {
      signal = opts.signal;
      return new Promise(() => {});
    });
    const { unmount } = mount();
    await waitFor(() => expect(signal).toBeInstanceOf(AbortSignal));
    expect(signal.aborted).toBe(false);
    unmount();
    await waitFor(() => expect(signal.aborted).toBe(true));
  });

  it("holds the height of the cards while loading, in the same shape as a card", async () => {
    mocks.getSimilar.mockImplementation(() => new Promise(() => {}));
    const { container } = mount();
    const section = await waitFor(() => {
      const el = container.querySelector("[data-similar]");
      expect(el).not.toBeNull();
      return el;
    });
    expect(section).toHaveAttribute("data-state", "loading");
    expect(section.querySelectorAll("li[aria-hidden='true']").length).toBe(6);
  });

  it("is a heading with an accessible name tied to its section", async () => {
    mocks.getSimilar.mockResolvedValue(similar(3));
    mount();
    await screen.findByText("Other 0");
    expect(screen.getByRole("region", { name: "Similar products" })).toHaveAttribute("data-state", "ready");
  });
});

describe("SimilarItems, lazy", () => {
  let observers;
  beforeEach(() => {
    observers = [];
    globalThis.IntersectionObserver = class {
      constructor(callback, options) {
        this.callback = callback;
        this.options = options;
        this.disconnect = vi.fn();
        observers.push(this);
      }
      observe(node) {
        this.node = node;
      }
    };
  });
  afterEach(() => {
    delete globalThis.IntersectionObserver;
  });

  it("fetches nothing and takes no room until the section is near the screen, then fetches once", async () => {
    mocks.getSimilar.mockResolvedValue(similar(3));
    const { container } = mount();
    expect(mocks.getSimilar).not.toHaveBeenCalled();
    expect(container.querySelector("[data-similar]")).toBeNull();
    expect(container.querySelector("[data-similar-marker]")).not.toBeNull();
    expect(observers).toHaveLength(1);
    expect(observers[0].options.rootMargin).toMatch(/^\d+px/);

    act(() => observers[0].callback([{ isIntersecting: false }]));
    expect(mocks.getSimilar).not.toHaveBeenCalled();

    act(() => observers[0].callback([{ isIntersecting: true }]));
    expect(await screen.findByText("Other 0")).toBeInTheDocument();
    expect(mocks.getSimilar).toHaveBeenCalledTimes(1);
    expect(observers[0].disconnect).toHaveBeenCalled();
    expect(container.querySelector("[data-similar-marker]")).toBeNull();
  });

  it("leaves no trace at all when it turns out there is nothing to show", async () => {
    mocks.getSimilar.mockResolvedValue([]);
    const { container } = mount();
    act(() => observers[0].callback([{ isIntersecting: true }]));
    await waitFor(() => expect(mocks.getSimilar).toHaveBeenCalled());
    await waitFor(() => expect(container.querySelector("[data-similar]")).toBeNull());
    expect(container.querySelector("[data-similar-marker]")).toBeNull();
  });

  it("never shows the previous product's results under the next one", async () => {
    mocks.getSimilar.mockImplementation((id) => Promise.resolve(id === "first" ? similar(3) : new Promise(() => {})));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const ui = (id) => (
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <SimilarItems key={id} itemId={id} businessId="b" />
        </QueryClientProvider>
      </MemoryRouter>
    );
    const { rerender } = render(ui("first"));
    act(() => observers[0].callback([{ isIntersecting: true }]));
    expect(await screen.findByText("Other 0")).toBeInTheDocument();
    rerender(ui("second"));
    expect(screen.queryByText("Other 0")).toBeNull();
  });
});
