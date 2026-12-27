import { describe, expect, it, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const state = { value: { entries: [], isPending: true, isError: false, refetch: vi.fn() } };
vi.mock("../../hooks/useFlashSales.js", () => ({ useFlashStrip: () => state.value }));
vi.mock("../../hooks/useOnlineStatus.js", () => ({ useOnlineStatus: () => true }));
vi.mock("./FlashSaleCard.jsx", () => ({ default: () => <div data-testid="card" /> }));
vi.mock("./FlashSkeleton.jsx", () => ({ default: () => <div data-testid="skeleton" /> }));
vi.mock("../home/HeatSection.jsx", () => ({ default: ({ children }) => <section>{children}</section> }));
vi.mock("../cards/HScroller.jsx", () => ({ default: ({ children }) => <div>{children}</div> }));

import FlashStrip from "./FlashStrip.jsx";

const show = () => render(<MemoryRouter><FlashStrip /></MemoryRouter>);

describe("flash strip space", () => {
  beforeEach(() => {
    localStorage.clear();
    state.value = { entries: [], isPending: true, isError: false, refetch: vi.fn() };
  });
  it("draws nothing while loading when the last visit had no sales", () => {
    const { container, queryAllByTestId } = show();
    expect(queryAllByTestId("skeleton")).toHaveLength(0);
    expect(container.firstChild).toBeNull();
  });
  it("keeps the space while loading when the last visit had sales", () => {
    localStorage.setItem("epic-flash-seen:home", "1");
    expect(show().queryAllByTestId("skeleton").length).toBeGreaterThan(0);
  });
  it("remembers sales once they arrive and forgets them when there are none", () => {
    state.value = { entries: [{ sale: { id: "a", endsAt: "2030-01-01T00:00:00Z" } }], isPending: false, isError: false, refetch: vi.fn() };
    show();
    expect(localStorage.getItem("epic-flash-seen:home")).toBe("1");
    state.value = { entries: [], isPending: false, isError: false, refetch: vi.fn() };
    show();
    expect(localStorage.getItem("epic-flash-seen:home")).toBeNull();
  });
});
