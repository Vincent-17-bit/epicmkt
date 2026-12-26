import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { axe } from "vitest-axe";
import * as mock from "../../api/mockOfficialStores.js";

const api = {
  listOfficialStores: vi.fn(mock.listOfficialStores), setOfficialStore: vi.fn(mock.setOfficialStore), removeOfficialStore: vi.fn(mock.removeOfficialStore),
  listBusinesses: vi.fn(async () => ({ rows: [{ id: "b9", name: "Bata Shoes", town: "Kisumu" }], total: 1 }))
};
vi.mock("../../api/index.js", () => ({ api, default: api }));
const { default: OfficialStoresPage } = await import("./OfficialStoresPage.jsx");
const renderPage = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><OfficialStoresPage /></MemoryRouter></QueryClientProvider>);
afterEach(() => { cleanup(); mock.resetOfficialStoresMock(); Object.values(api).forEach((f) => f.mockClear()); });

describe("Official stores", () => {
  it("lists a store that is official for some brands", async () => {
    renderPage();
    const input = await screen.findByLabelText("Brands of Lakeside Provisions");
    expect(input).toHaveValue("Adidas, Nike");
  });
  it("makes a found store official for all products", async () => {
    renderPage();
    await screen.findByLabelText("Brands of Lakeside Provisions");
    fireEvent.change(screen.getByLabelText("Find a store"), { target: { value: "Bata" } });
    fireEvent.click(await screen.findByRole("button", { name: /Bata Shoes/ }));
    fireEvent.click(screen.getByRole("button", { name: "Make official" }));
    await waitFor(() => expect(api.setOfficialStore).toHaveBeenCalledWith("b9", { all: true, brands: [], note: null }));
    expect(await screen.findByText("Store is now official.")).toBeInTheDocument();
  });
  it("makes a store official for only some brands, and needs at least one brand", async () => {
    renderPage();
    await screen.findByLabelText("Brands of Lakeside Provisions");
    fireEvent.change(screen.getByLabelText("Find a store"), { target: { value: "Bata" } });
    fireEvent.click(await screen.findByRole("button", { name: /Bata Shoes/ }));
    fireEvent.click(screen.getByLabelText("Only some brands", { selector: 'form[aria-label="Make a store official"] input' }));
    expect(screen.getByRole("button", { name: "Make official" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Brands \(separate/), { target: { value: "Bata, Hush Puppies" } });
    fireEvent.click(screen.getByRole("button", { name: "Make official" }));
    await waitFor(() => expect(api.setOfficialStore).toHaveBeenCalledWith("b9", { all: false, brands: ["Bata", "Hush Puppies"], note: null }));
  });
  it("switches a store from some brands to all products", async () => {
    renderPage();
    const row = (await screen.findByLabelText("Brands of Lakeside Provisions")).closest("tr");
    fireEvent.click(within(row).getByLabelText("All products"));
    fireEvent.click(within(row).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.setOfficialStore).toHaveBeenCalledWith("b1", { all: true, brands: [], note: "Authorised dealer" }));
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
  });
  it("removes the label", async () => {
    renderPage();
    const row = (await screen.findByLabelText("Brands of Lakeside Provisions")).closest("tr");
    fireEvent.click(within(row).getByRole("button", { name: /Remove/ }));
    await waitFor(() => expect(api.removeOfficialStore).toHaveBeenCalledWith("b1"));
    expect(await screen.findByText("No official stores yet.")).toBeInTheDocument();
  });
  it("has no serious accessibility problems", async () => {
    const { container } = renderPage();
    await screen.findByLabelText("Brands of Lakeside Provisions");
    const bad = (await axe(container, { rules: { "color-contrast": { enabled: false } } })).violations.filter((v) => ["serious", "critical"].includes(v.impact));
    expect(bad).toEqual([]);
  });
});
