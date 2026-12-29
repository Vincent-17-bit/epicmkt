import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const base = (over = {}) => ({ id: "christmas", name: "Christmas & New Year", theme: "christmas", headline: "Make this Christmas count", subline: "Gifts.", startsOn: "2026-12-01", endsOn: "2027-01-05", enabled: false, live: false, tied: 0, ...over });
const api = {
  getSeasons: vi.fn(async () => [base(), base({ id: "easter", name: "Easter", enabled: true, live: true, tied: 3 })]),
  saveSeason: vi.fn(async () => [base({ enabled: true, live: true })]),
  seasonsDefault: vi.fn(async () => [base()]),
};
vi.mock("../../api/index.js", () => ({ api, default: api }));
vi.mock("../../components/Toast.jsx", () => ({ useToast: () => ({ push: vi.fn() }) }));
const { default: SeasonsSettings } = await import("./SeasonsSettings.jsx");

const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SeasonsSettings /></QueryClientProvider>);
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Seasons settings", () => {
  it("shows each season with its state and how many items shops tied", async () => {
    wrap();
    const easter = await screen.findByRole("form", { name: "Easter" });
    expect(within(easter).getByText("Live now")).toBeInTheDocument();
    expect(within(easter).getByText("3 items tied by shops")).toBeInTheDocument();
    expect(within(screen.getByRole("form", { name: "Christmas & New Year" })).getByText("Off")).toBeInTheDocument();
  });

  it("switches a season on and saves it with a reason", async () => {
    wrap();
    const form = await screen.findByRole("form", { name: "Christmas & New Year" });
    const save = within(form).getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    fireEvent.click(within(form).getByLabelText("Switch this season on"));
    expect(save).toBeEnabled();
    fireEvent.click(save);
    await waitFor(() => expect(api.saveSeason).toHaveBeenCalled());
    expect(api.saveSeason.mock.calls[0][0]).toMatchObject({ id: "christmas", enabled: true });
    expect(api.saveSeason.mock.calls[0][1].length).toBeGreaterThan(4);
  });

  it("will not save when the last day is before the first", async () => {
    wrap();
    const form = await screen.findByRole("form", { name: "Christmas & New Year" });
    fireEvent.change(within(form).getByLabelText(/^Last day/), { target: { value: "2026-11-01" } });
    expect(within(form).getByRole("button", { name: "Save" })).toBeDisabled();
    expect(within(form).getByText("The last day must be on or after the first day.")).toBeInTheDocument();
  });

  it("puts the whole site back to normal in one press", async () => {
    wrap();
    fireEvent.click(await screen.findByRole("button", { name: "Back to the normal site" }));
    await waitFor(() => expect(api.seasonsDefault).toHaveBeenCalled());
  });

  it("ends a live season at any time after one confirmation, keeping its dates", async () => {
    wrap();
    const easter = await screen.findByRole("form", { name: "Easter" });
    fireEvent.click(within(easter).getByRole("button", { name: "End this season now" }));
    expect(api.saveSeason).not.toHaveBeenCalled();
    expect(within(easter).getByText(/Buyers see the normal site within a minute/)).toBeInTheDocument();
    fireEvent.click(within(easter).getByRole("button", { name: "Yes, end it now" }));
    await waitFor(() => expect(api.saveSeason).toHaveBeenCalled());
    expect(api.saveSeason.mock.calls[0][0]).toMatchObject({ id: "easter", enabled: false, startsOn: "2026-12-01", endsOn: "2027-01-05" });
  });
});
