import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../auth/AuthContext.jsx", () => ({ useAuth: () => ({ admin: { role: "owner" }, status: "admin", demo: false }) }));

const api = {
  getModerationCounts: vi.fn(async () => ({ flags_open: 0, flags_replied: 0, flags_overdue: 0, reports_open: 2, items_hidden: 0 })),
  listFlags: vi.fn(async () => ({ total: 0, rows: [] })),
  listReports: vi.fn(),
  listCatalog: vi.fn(async () => ({ total: 0, rows: [] })),
  setReportStatus: vi.fn(async () => true),
};
vi.mock("../api/index.js", () => ({ api, default: api }));

const { default: ModerationPage } = await import("./ModerationPage.jsx");
const { ToastProvider } = await import("../components/Toast.jsx");

const row = (over) => ({ id: "r1", business_id: "b1", business_name: "Lakeside Provisions", item_id: null, item_name: null, reason: "wrong-info", details: null, status: "open", created_at: "2026-11-20T08:00:00Z", open_for_business: 1, ...over });
const show = (path) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}><ToastProvider><ModerationPage /></ToastProvider></MemoryRouter>
  </QueryClientProvider>,
);

beforeEach(() => { api.listReports.mockResolvedValue({ total: 2, rows: [row(), row({ id: "r2", item_id: "i1", item_name: "Dairy meal" })] }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("a report about one item", () => {
  it("names the item and links to the catalogue tab searched for it; a whole-business report says so", async () => {
    show("/?tab=reports");
    const link = await screen.findByRole("link", { name: "Dairy meal" });
    expect(link).toHaveAttribute("href", "/admin/moderation?tab=catalogue&q=Dairy%20meal");
    expect(screen.getByText("Whole business")).toBeInTheDocument();
  });

  it("opens the catalogue tab already searching for that item", async () => {
    show("/?tab=catalogue&q=Dairy%20meal");
    await waitFor(() => expect(api.listCatalog).toHaveBeenCalledWith(expect.objectContaining({ search: "Dairy meal" })));
  });

  it("opens the catalogue tab with no search when there is no q", async () => {
    show("/?tab=catalogue");
    await waitFor(() => expect(api.listCatalog).toHaveBeenCalledWith(expect.objectContaining({ search: "" })));
  });
});
