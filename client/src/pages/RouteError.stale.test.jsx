// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import RouteError from "./RouteError.jsx";

const reload = vi.fn();
const original = window.location;

const show = (message) => {
  const Broken = () => {
    throw new Error(message);
  };
  const router = createMemoryRouter([{ path: "/", element: <Broken />, errorElement: <RouteError /> }]);
  return render(<RouterProvider router={router} />);
};

beforeEach(() => {
  sessionStorage.clear();
  reload.mockClear();
  Object.defineProperty(window, "location", { configurable: true, value: { ...original, reload } });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(window, "location", { configurable: true, value: original });
});

describe("a page file that is gone after a deploy", () => {
  it.each(["Failed to fetch dynamically imported module: /assets/x.js", "Unable to preload CSS for /assets/x.css"])("reloads: %s", (message) => {
    show(message);
    expect(reload).toHaveBeenCalled();
  });

  it("reloads again after a later deploy in the same tab", () => {
    sessionStorage.setItem("chunk-reloaded", String(Date.now() - 60_000));
    show("Importing a module script failed");
    expect(reload).toHaveBeenCalled();
  });

  it("does not loop when the reload did not help", () => {
    sessionStorage.setItem("chunk-reloaded", String(Date.now()));
    show("Importing a module script failed");
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByText("Something went wrong")).toBeTruthy();
  });
});
