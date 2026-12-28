import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AlsoViewed, { pickAlsoViewed } from "./AlsoViewed.jsx";

const mocks = vi.hoisted(() => ({ getSimilar: vi.fn(), getAlsoViewed: vi.fn() }));
const logEvent = vi.hoisted(() => vi.fn());
vi.mock("../../api/index.js", () => ({ logEvent, items: mocks }));

const pricing = { regularPrice: 500, salePrice: 500, savings: 0, discountPercent: 0, unit: null, variants: [] };
const rows = (ids) =>
  ids.map((id, i) => ({ id, name: `Item ${id}`, imageUrl: "b.png", availability: "available", pricing, business: { id: `b${i}`, slug: `shop-${i}`, name: `Shop ${i}`, verified: false } }));

const mount = () =>
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <AlsoViewed itemId="cur" businessId="b-cur" />
      </QueryClientProvider>
    </MemoryRouter>
  );

beforeEach(() => {
  mocks.getSimilar.mockReset().mockResolvedValue([]);
  mocks.getAlsoViewed.mockReset();
  logEvent.mockReset();
});

describe("pickAlsoViewed", () => {
  it("drops the current item, anything in Similar products, duplicates and rows without a store", () => {
    const input = [...rows(["cur", "a", "a", "b", "c"]), { id: "d", name: "x", business: {} }];
    expect(pickAlsoViewed(input, { itemId: "cur", skip: ["b"] }).map((r) => r.id)).toEqual(["a", "c"]);
  });

  it("keeps at most 12 in the order given", () => {
    const ids = Array.from({ length: 20 }, (_, i) => `i${i}`);
    expect(pickAlsoViewed(rows(ids), { itemId: "cur", skip: [] }).map((r) => r.id)).toEqual(ids.slice(0, 12));
  });

  it("copes with a missing or malformed answer", () => {
    expect(pickAlsoViewed(null, { itemId: "cur", skip: [] })).toEqual([]);
    expect(pickAlsoViewed([null, {}], { itemId: "cur", skip: [] })).toEqual([]);
  });
});

describe("AlsoViewed", () => {
  it("shows the row with at least four items and counts a click", async () => {
    mocks.getAlsoViewed.mockResolvedValue(rows(["a", "b", "c", "d", "e"]));
    mount();
    expect(await screen.findByRole("heading", { name: "Customers also viewed" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    expect(mocks.getAlsoViewed).toHaveBeenCalledWith("cur", expect.any(Object));
    await userEvent.click(screen.getByRole("link", { name: /Item b/ }));
    expect(logEvent).toHaveBeenCalledWith("also_viewed_click", { businessId: "b-cur", itemId: "cur", targetItemId: "b", targetBusinessId: "b1", position: 2 });
  });

  it("renders nothing under four items, including after Similar products are removed", async () => {
    mocks.getAlsoViewed.mockResolvedValue(rows(["a", "b", "c", "d", "e"]));
    mocks.getSimilar.mockResolvedValue(rows(["a", "b"]));
    const { container } = mount();
    await waitFor(() => expect(mocks.getSimilar).toHaveBeenCalled());
    await waitFor(() => expect(container.querySelector("[aria-busy='true']")).toBeNull());
    expect(screen.queryByRole("heading", { name: "Customers also viewed" })).toBeNull();
  });

  it("renders nothing when the answer is empty", async () => {
    mocks.getAlsoViewed.mockResolvedValue([]);
    mount();
    await waitFor(() => expect(mocks.getAlsoViewed).toHaveBeenCalled());
    expect(screen.queryByRole("heading", { name: "Customers also viewed" })).toBeNull();
  });
});
