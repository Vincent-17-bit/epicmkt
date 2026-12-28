import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

const api = { getMessagingMode: vi.fn() };
vi.mock("../api/index.js", () => ({ api }));
const { default: MessagingModeBanner } = await import("./MessagingModeBanner.jsx");

const show = (mode, props) => {
  api.getMessagingMode.mockResolvedValue({ mode });
  return render(<QueryClientProvider client={new QueryClient()}><MessagingModeBanner {...props} /></QueryClientProvider>);
};

afterEach(cleanup);

describe("messaging mode", () => {
  it("shows a Test mode badge that says nothing is being sent", async () => {
    show("mock");
    expect(await screen.findByText("Test mode")).toBeInTheDocument();
    expect(screen.getByText(/not being sent/)).toBeInTheDocument();
  });

  it("says Live only where asked, and no badge when live", async () => {
    show("live", { showLive: true });
    expect(await screen.findByText(/sent for real/)).toBeInTheDocument();
    expect(screen.queryByText("Test mode")).not.toBeInTheDocument();
  });
});
