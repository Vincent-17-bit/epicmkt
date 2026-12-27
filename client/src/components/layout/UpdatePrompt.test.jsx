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

  it("Reload reloads the page even when no worker is waiting (the new one already took over)", async () => {
    render(<UpdatePrompt />);
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(state.update).toHaveBeenCalledWith(true);
  });

  it("Reload still reloads when asking the worker fails", async () => {
    state.update = vi.fn().mockRejectedValue(new Error("no worker"));
    render(<UpdatePrompt />);
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it("Later hides the prompt without reloading", () => {
    render(<UpdatePrompt />);
    fireEvent.click(screen.getByRole("button", { name: "Later" }));
    expect(state.setNeedRefresh).toHaveBeenCalledWith(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
