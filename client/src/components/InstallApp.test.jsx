import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import InstallApp from "./InstallApp.jsx";
import { resetInstallForTests } from "../lib/installPrompt.js";

afterEach(() => {
  resetInstallForTests();
  vi.restoreAllMocks();
});

const offer = () => {
  const event = new Event("beforeinstallprompt", { cancelable: true });
  event.prompt = vi.fn(() => Promise.resolve());
  event.userChoice = Promise.resolve({ outcome: "accepted" });
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
};

describe("InstallApp", () => {
  it("draws nothing where the app cannot be installed", () => {
    window.matchMedia = vi.fn(() => ({ matches: false }));
    const { container } = render(<InstallApp />);
    expect(container).toBeEmptyDOMElement();
  });

  it("appears when the browser offers an install and starts it on a tap", async () => {
    window.matchMedia = vi.fn(() => ({ matches: false }));
    render(<InstallApp />);
    const event = offer();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Install app" }));
    });
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Install app" })).toBeNull();
  });

  it("explains Add to Home Screen on an iPhone", () => {
    window.matchMedia = vi.fn(() => ({ matches: false }));
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)");
    render(<InstallApp />);
    fireEvent.click(screen.getByRole("button", { name: "Install app" }));
    expect(screen.getByRole("status")).toHaveTextContent("Add to Home Screen");
  });

  it("explains the browser menu on an Android phone that has not offered an install", () => {
    window.matchMedia = vi.fn(() => ({ matches: false }));
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36");
    render(<InstallApp />);
    fireEvent.click(screen.getByRole("button", { name: "Install app" }));
    expect(screen.getByRole("status")).toHaveTextContent("browser menu");
  });
});
