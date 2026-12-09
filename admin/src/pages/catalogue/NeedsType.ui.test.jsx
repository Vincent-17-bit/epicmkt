import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { axe } from "vitest-axe";
import * as mock from "../../api/mockItemTypeReview.js";

const api = {
  listItemTypeReview: vi.fn(mock.listItemTypeReview), resolveItemTypeReview: vi.fn(mock.resolveItemTypeReview),
  dismissItemTypeReview: vi.fn(mock.dismissItemTypeReview), listRequestTypes: vi.fn(mock.listReviewTypes)
};
vi.mock("../../api/index.js", () => ({ api, default: api }));
const { default: NeedsTypePage } = await import("./NeedsTypePage.jsx");
const renderPage = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><NeedsTypePage /></MemoryRouter></QueryClientProvider>);
afterEach(() => { cleanup(); mock.resetItemTypeReviewMock(); Object.values(api).forEach((f) => f.mockClear()); });
const card = async (name) => (await screen.findByRole("heading", { name })).closest("li");
const serious = async (container) => (await axe(container, { rules: { "color-contrast": { enabled: false } } })).violations.filter((v) => ["serious", "critical"].includes(v.impact));

describe("Items needing a type", () => {
  it("shows the shop, why the item is here and the candidate types", async () => {
    renderPage();
    const c = await card("Shirt");
    expect(within(c).getByRole("link", { name: "Little Ones" })).toHaveAttribute("href", "/admin/businesses/s2");
    expect(c).toHaveTextContent("Several types matched the name.");
    await waitFor(() => expect(c).toHaveTextContent("Candidates: Clothing, Laundry by item."));
  });

  it("keeps Set type disabled until a type is chosen, then sets it and says the item stays live", async () => {
    renderPage();
    const c = await card("Mystery thing");
    expect(within(c).getByRole("button", { name: "Set type" })).toBeDisabled();
    await waitFor(() => expect(within(c).getByRole("option", { name: "Other" })).toBeInTheDocument());
    fireEvent.change(within(c).getByLabelText("Product type"), { target: { value: "other" } });
    fireEvent.click(within(c).getByRole("button", { name: "Set type" }));
    await waitFor(() => expect(api.resolveItemTypeReview).toHaveBeenCalledWith("i1", "other"));
    expect(await screen.findByText("Type set. The item stays live.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Mystery thing" })).not.toBeInTheDocument());
  });

  it("explains a refusal when the type needs details the item does not have", async () => {
    renderPage();
    const c = await card("Bread 400g");
    await waitFor(() => expect(within(c).getByRole("option", { name: "Bread" })).toBeInTheDocument());
    fireEvent.change(within(c).getByLabelText("Product type"), { target: { value: "bread" } });
    fireEvent.click(within(c).getByRole("button", { name: "Set type" }));
    expect(await screen.findByText(/needs details this item does not have yet/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Bread 400g" })).toBeInTheDocument();
  });

  it("can leave an item for the seller", async () => {
    renderPage();
    const c = await card("Mystery thing");
    fireEvent.click(within(c).getByRole("button", { name: "Leave for the seller" }));
    await waitFor(() => expect(api.dismissItemTypeReview).toHaveBeenCalledWith("i1", null));
    expect(await screen.findByText("Left for the seller to fix.")).toBeInTheDocument();
  });

  it("has no serious accessibility violations", async () => {
    const { container } = renderPage();
    await screen.findByRole("heading", { name: "Shirt" });
    expect(await serious(container)).toEqual([]);
  });
});
