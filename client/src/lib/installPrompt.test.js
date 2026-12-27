import { afterEach, describe, expect, it, vi } from "vitest";
import { installStatus, promptInstall, resetInstallForTests, subscribeInstall } from "./installPrompt.js";

const fire = (outcome = "accepted") => {
  const event = new Event("beforeinstallprompt", { cancelable: true });
  event.prompt = vi.fn(() => Promise.resolve());
  event.userChoice = Promise.resolve({ outcome });
  window.dispatchEvent(event);
  return event;
};

afterEach(() => {
  resetInstallForTests();
  vi.restoreAllMocks();
});

describe("install prompt", () => {
  it("is unavailable until the browser offers an install", () => {
    expect(installStatus()).toBe("unavailable");
  });

  it("keeps the offer, tells listeners, and shows the browser's own prompt on request", async () => {
    const seen = vi.fn();
    const stop = subscribeInstall(seen);
    const event = fire();
    expect(event.defaultPrevented).toBe(false);
    expect(installStatus()).toBe("ready");
    expect(seen).toHaveBeenCalled();
    expect(await promptInstall()).toBe("accepted");
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(installStatus()).toBe("unavailable");
    stop();
  });

  it("reports a refusal, and a prompt that throws, without crashing", async () => {
    fire("dismissed");
    expect(await promptInstall()).toBe("dismissed");
    const event = fire();
    event.prompt = () => Promise.reject(new Error("blocked"));
    expect(await promptInstall()).toBe("unavailable");
  });

  it("is installed once the app is running standalone or the browser says so", () => {
    window.matchMedia = vi.fn(() => ({ matches: true }));
    expect(installStatus()).toBe("installed");
    window.matchMedia = vi.fn(() => ({ matches: false }));
    fire();
    window.dispatchEvent(new Event("appinstalled"));
    expect(installStatus()).toBe("installed");
  });

  it("shows the Add to Home Screen steps on an iPhone, which has no install prompt", () => {
    window.matchMedia = vi.fn(() => ({ matches: false }));
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)");
    expect(installStatus()).toBe("ios");
  });
});
