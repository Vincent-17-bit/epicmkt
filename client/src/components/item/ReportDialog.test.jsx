import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const reportBusiness = vi.hoisted(() => vi.fn());
vi.mock("../../api/index.js", () => ({ reportBusiness }));

import ReportDialog from "./ReportDialog.jsx";

const business = { id: "b-1", name: "Tilisi Barbers" };
const show = (props) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}><ReportDialog business={business} open onClose={() => {}} {...props} /></QueryClientProvider>);
const send = async (user) => {
  await user.selectOptions(screen.getByRole("combobox"), "wrong-info");
  await user.click(screen.getByRole("button", { name: "Send report" }));
};

beforeEach(() => reportBusiness.mockReset().mockResolvedValue({ ok: true }));

describe("ReportDialog", () => {
  it("reports the whole business when no item is given, without an itemId", async () => {
    const user = userEvent.setup();
    show();
    expect(screen.getByText("Tilisi Barbers")).toBeInTheDocument();
    await send(user);
    expect(reportBusiness.mock.calls[0][0]).toEqual({ businessId: "b-1", reason: "wrong-info", message: "", contact: "" });
    expect(await screen.findByText("We will review Tilisi Barbers and fix anything that is wrong.")).toBeInTheDocument();
  });

  it("reports one item of the business when an item is given, and says so", async () => {
    const user = userEvent.setup();
    show({ item: { id: "i-9", name: "Haircut" } });
    expect(screen.getByText("Haircut · Tilisi Barbers")).toBeInTheDocument();
    await send(user);
    expect(reportBusiness.mock.calls[0][0]).toEqual({ businessId: "b-1", itemId: "i-9", reason: "wrong-info", message: "", contact: "" });
    expect(await screen.findByText("We will review this item at Tilisi Barbers and fix anything that is wrong.")).toBeInTheDocument();
  });

  it("names an item without a known name as 'One item'", () => {
    show({ item: { id: "i-9" } });
    expect(screen.getByText("One item · Tilisi Barbers")).toBeInTheDocument();
  });
});
