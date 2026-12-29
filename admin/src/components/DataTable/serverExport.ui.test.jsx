import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

const exportThroughServer = vi.fn(async () => true);
vi.mock("../../lib/serverExport.js", async (original) => ({ ...(await original()), exportThroughServer }));
const { mountApp } = await import("../../test/mountApp.jsx");

beforeEach(() => { localStorage.clear(); window.innerWidth = 1440; exportThroughServer.mockClear(); });
afterEach(cleanup);

describe("Businesses download window, short list", () => {
  it("asks the admin-export function for the rows on screen instead of building the file in the browser", async () => {
    const user = userEvent.setup();
    const created = vi.fn();
    URL.createObjectURL = created;
    mountApp("/admin/businesses", "light");
    await screen.findByRole("grid");
    expect(screen.queryByRole("button", { name: /^CSV$/ })).not.toBeInTheDocument(); // one place to download
    await user.click(await screen.findByRole("button", { name: /^Download$/ }));
    const dialog = await screen.findByRole("dialog");
    await user.selectOptions(within(dialog).getByLabelText("File type"), "short");
    await user.click(within(dialog).getByRole("button", { name: /^Download$/ }));
    await waitFor(() => expect(exportThroughServer).toHaveBeenCalledTimes(1));
    const call = exportThroughServer.mock.calls[0][0];
    expect(call.dataset).toBe("businesses");
    expect(call.ids.length).toBeGreaterThan(0);
    expect(call.ids.every((id) => typeof id === "string")).toBe(true);
    expect(created).not.toHaveBeenCalled(); // nothing was saved by the page itself
  });
});
