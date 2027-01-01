import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { items } from "../../api/index.js";
import TrendingTiles, { tilePath } from "./TrendingTiles.jsx";

vi.mock("../../api/index.js", () => ({ items: { getTrending: vi.fn() } }));

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <TrendingTiles />
      </MemoryRouter>
    </QueryClientProvider>
  );

beforeEach(() => vi.mocked(items.getTrending).mockReset());

describe("TrendingTiles", () => {
  it("sends each kind of search to the right page", () => {
    expect(tilePath({ kind: "product", term: "gas", slug: "shop", itemId: "i1" })).toBe("/b/shop/i/i1");
    expect(tilePath({ kind: "store", term: "mama", slug: "mama" })).toBe("/b/mama");
    expect(tilePath({ kind: "category", term: "barber", slug: "barbershop" })).toBe("/c/barbershop");
    expect(tilePath({ kind: "flash", term: "red shoes" })).toBe("/search?q=red%20shoes");
  });

  it("shows the most searched first, as links", async () => {
    vi.mocked(items.getTrending).mockResolvedValue({
      popular: [
        { term: "solar lamp", count: 2, kind: "product" },
        { term: "gas", count: 9, kind: "product" }
      ]
    });
    show();
    const links = await screen.findAllByRole("link");
    expect(links.map((a) => a.textContent)).toEqual(["gas", "solar lamp"]);
  });

  it("disappears when nothing is trending", async () => {
    vi.mocked(items.getTrending).mockResolvedValue({ popular: [] });
    const { container } = show();
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
