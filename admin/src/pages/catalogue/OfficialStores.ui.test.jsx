import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { axe } from "vitest-axe";
import * as mock from "../../api/mockOfficialStores.js";

const api = {
  listOfficialStores: vi.fn(mock.listOfficialStores), setOfficialStore: vi.fn(mock.setOfficialStore), removeOfficialStore: vi.fn(mock.removeOfficialStore),
  listBusinesses: vi.fn(async () => ({ rows: [{ id: "b9", name: "Bata Shoes", town: "Kisumu" }], total: 1 })),
  getBusinessItems: vi.fn(async () => [{ id: "p1", name: "Red shoe", brand: "" }, { id: "p2", name: "Blue boot", brand: "Bata" }])
};
vi.mock("../../api/index.js", () => ({ api, default: api }));
const { default: OfficialStoresPage } = await import("./OfficialStoresPage.jsx");
const renderPage = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><OfficialStoresPage /></MemoryRouter></QueryClientProvider>);
afterEach(() => { cleanup(); mock.resetOfficialStoresMock(); Object.values(api).forEach((f) => f.mockClear()); });

const editStore = async () => fireEvent.click(await screen.findByRole("button", { name: "Edit Bonde Pharmacy" }));
const pickBata = async () => {
  await screen.findByText(/Adidas, Nike/);
  fireEvent.change(screen.getByLabelText("Add a store"), { target: { value: "Bata" } });
  fireEvent.click(await screen.findByRole("button", { name: /Bata Shoes/ }));
};

describe("Official stores", () => {
  it("lists a store with what its label covers", async () => {
    renderPage();
    expect(await screen.findByText("2 brands: Adidas, Nike")).toBeInTheDocument();
  });
  it("makes a found store official for all products", async () => {
    renderPage();
    await pickBata();
    fireEvent.click(screen.getByRole("button", { name: "Make official" }));
    await waitFor(() => expect(api.setOfficialStore).toHaveBeenCalledWith("b9", { all: true, brands: [], items: [], note: null }));
    expect(await screen.findByText("Store is now official.")).toBeInTheDocument();
  });
  it("chooses single products, and needs at least one choice", async () => {
    renderPage();
    await pickBata();
    fireEvent.click(screen.getByLabelText("Only some brands or products"));
    expect(screen.getByRole("button", { name: "Make official" })).toBeDisabled();
    fireEvent.click(await screen.findByRole("checkbox", { name: /Red shoe/ }));
    expect(screen.getByText("1 of 2 products will show the label.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Make official" }));
    await waitFor(() => expect(api.setOfficialStore).toHaveBeenCalledWith("b9", { all: false, brands: [], items: ["p1"], note: null }));
  });
  it("chooses a brand, which covers its products", async () => {
    renderPage();
    await pickBata();
    fireEvent.click(screen.getByLabelText("Only some brands or products"));
    fireEvent.click(await screen.findByRole("checkbox", { name: "Bata" }));
    expect(screen.getByRole("checkbox", { name: /Blue boot.*by brand/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Make official" }));
    await waitFor(() => expect(api.setOfficialStore).toHaveBeenCalledWith("b9", { all: false, brands: ["Bata"], items: [], note: null }));
  });
  it("switches a store from some brands to all products", async () => {
    renderPage();
    await editStore();
    fireEvent.click(screen.getByLabelText("All products"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.setOfficialStore).toHaveBeenCalledWith("b-0001", { all: true, brands: [], items: [], note: "Authorised dealer" }));
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
  });
  it("removes the label", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Remove Bonde Pharmacy" }));
    await waitFor(() => expect(api.removeOfficialStore).toHaveBeenCalledWith("b-0001"));
    expect(await screen.findByText(/No official stores yet/)).toBeInTheDocument();
  });
  it("has no serious accessibility problems with a store open", async () => {
    const { container } = renderPage();
    await editStore();
    fireEvent.click(screen.getByLabelText("Only some brands or products"));
    await screen.findByRole("checkbox", { name: /Red shoe/ });
    const bad = (await axe(container, { rules: { "color-contrast": { enabled: false } } })).violations.filter((v) => ["serious", "critical"].includes(v.impact));
    expect(bad).toEqual([]);
  });
});
