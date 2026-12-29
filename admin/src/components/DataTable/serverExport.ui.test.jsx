import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

const { api } = await import("../../api/index.js");
const { mountApp } = await import("../../test/mountApp.jsx");

beforeEach(() => { localStorage.clear(); window.innerWidth = 1440; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("Businesses download window", () => {
  it("still gives a file, with the download recorded, when the export function is older than the report", async () => {
    const user = userEvent.setup();
    const saved = vi.fn(() => "blob:test");
    URL.createObjectURL = saved;
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(api, "getBusinessReportDetails").mockRejectedValue({ code: "bad_request" });
    const recorded = vi.spyOn(api, "exportDataset");
    mountApp("/admin/businesses", "light");
    await screen.findByRole("grid");
    expect(screen.queryByRole("button", { name: /^CSV$/ })).not.toBeInTheDocument(); // one place to download
    await user.click(await screen.findByRole("button", { name: /^Download$/ }));
    const dialog = await screen.findByRole("dialog");
    await user.selectOptions(within(dialog).getByLabelText("File type"), "csv");
    await user.click(within(dialog).getByRole("button", { name: /^Download$/ }));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    expect(recorded.mock.calls[0][0].dataset).toBe("businesses");
    expect(await screen.findByText(/until the export function in Supabase is updated/)).toBeInTheDocument();
  });
});
