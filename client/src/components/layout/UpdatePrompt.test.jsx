import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = { needRefresh: true, update: vi.fn(), setNeedRefresh: vi.fn() };

vi.mock("virtual:pwa-register/react", () => ({
  useRegisterSW: () => ({ needRefresh: [state.needRefresh, state.setNeedRefresh], updateServiceWorker: state.update })
}));

import UpdatePrompt from "./UpdatePrompt.jsx";

const original = window.location;
const reload = vi.fn();

beforeEach(() => {
  state.needRefresh = true;
  state.update = vi.fn().mockResolvedValue(undefined);
  state.setNeedRefresh = vi.fn();
  reload.mockClear();
  Object.defineProperty(window, "location", { configurable: true, value: { ...original, reload } });
});

afterEach(() => Object.defineProperty(window, "location", { configurable: true, value: original }));

describe("UpdatePrompt", () => {
  it("shows nothing until an update is ready", () => {
    state.needRefresh = false;
    const { container } = render(<UpdatePrompt />);
    expect(container).toBeEmptyDOMElement();
  });

  it("Update now reloads the page even when no worker is waiting (the new one already took over)", async () => {
    render(<UpdatePrompt />);
    fireEvent.click(screen.getByRole("button", { name: "Update now" }));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(state.update).toHaveBeenCalledWith(true);
  });

  it("Update now still reloads when asking the worker fails", async () => {
    state.update = vi.fn().mockRejectedValue(new Error("no worker"));
    render(<UpdatePrompt />);
    fireEvent.click(screen.getByRole("button", { name: "Update now" }));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it("cannot be put off: there is no Later button", () => {
    render(<UpdatePrompt />);
    expect(screen.queryByRole("button", { name: "Later" })).toBeNull();
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("the quiet update", () => {
  const show = (value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value });
    fireEvent(document, new Event("visibilitychange"));
  };
  const awayFor = (ms) => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    show("hidden");
    now.mockReturnValue(1_000_000 + ms);
    show("visible");
    now.mockRestore();
  };
  afterEach(() => {
    delete document.visibilityState;
    document.body.innerHTML = "";
  });

  it("reloads for someone back after a long time away", async () => {
    render(<UpdatePrompt />);
    awayFor(11 * 60 * 1000);
    await waitFor(() => expect(reload).toHaveBeenCalled());
  });

  it("leaves a short absence alone", async () => {
    render(<UpdatePrompt />);
    awayFor(60 * 1000);
    await Promise.resolve();
    expect(reload).not.toHaveBeenCalled();
  });

  it("never reloads over something typed", async () => {
    render(<UpdatePrompt />);
    const field = document.body.appendChild(document.createElement("input"));
    fireEvent.input(field, { target: { value: "half a message" } });
    awayFor(11 * 60 * 1000);
    await Promise.resolve();
    expect(reload).not.toHaveBeenCalled();
  });

  it("never reloads over an open window", async () => {
    render(<UpdatePrompt />);
    document.body.insertAdjacentHTML("beforeend", '<div role="dialog" aria-modal="true"></div>');
    awayFor(11 * 60 * 1000);
    await Promise.resolve();
    expect(reload).not.toHaveBeenCalled();
  });
});
