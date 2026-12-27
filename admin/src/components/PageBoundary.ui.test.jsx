import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { lazy, Suspense } from "react";
import PageBoundary from "./PageBoundary.jsx";

afterEach(cleanup);

describe("PageBoundary", () => {
  it("shows a message and a Reload button when a page file cannot be downloaded", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const Missing = lazy(() => Promise.reject(new Error("Failed to fetch dynamically imported module")));
    render(<PageBoundary><Suspense fallback={null}><Missing /></Suspense></PageBoundary>);
    expect(await screen.findByRole("alert")).toHaveTextContent("This page could not be shown");
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
    quiet.mockRestore();
  });
});
