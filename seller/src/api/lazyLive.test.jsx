import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const off = vi.fn();
const live = { hasSession: vi.fn(async () => true), subscribe: vi.fn(() => off), login: vi.fn(async () => ({ ok: true })) };
vi.mock("./live.js", () => live);

const tick = () => new Promise((r) => setTimeout(r, 20));

describe("the lazily loaded live backend", () => {
  let lazy;
  beforeEach(async () => {
    vi.stubEnv("VITE_SUPABASE_URL", "https://ref.supabase.co");
    lazy = await import("./lazyLive.js");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("answers signed out without asking Supabase when nothing is saved", async () => {
    expect(await lazy.lazyLive.hasSession()).toBe(false);
    expect(live.hasSession).not.toHaveBeenCalled();
  });

  it("asks Supabase when a sign-in is saved", async () => {
    localStorage.setItem("sb-ref-auth-token", "{}");
    expect(await lazy.lazyLive.hasSession()).toBe(true);
    expect(live.hasSession).toHaveBeenCalled();
  });

  it("passes calls through", async () => {
    await expect(lazy.lazyLive.login("ES1", "pw")).resolves.toEqual({ ok: true });
    expect(live.login).toHaveBeenCalledWith("ES1", "pw");
  });

  it("unsubscribes, whether the backend had loaded or not", async () => {
    const stop = lazy.lazyLive.subscribe(["items"], () => {});
    await tick();
    stop();
    expect(off).toHaveBeenCalled();
    vi.clearAllMocks();
    lazy.lazyLive.subscribe(["items"], () => {})();
    await tick();
    expect(live.subscribe).not.toHaveBeenCalled();
  });
});
