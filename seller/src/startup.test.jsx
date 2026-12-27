import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";

// The real entry file and the real (live) backend: what a signed-out visitor's browser runs.
const createClient = vi.fn();
vi.mock("@supabase/supabase-js", async (actual) => {
  const real = await actual();
  return { ...real, createClient: (...a) => (createClient(...a), real.createClient(...a)) };
});

describe("a signed-out visit to the live build", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    localStorage.clear();
    createClient.mockClear();
  });

  it.each(["/", "/business"])("opening %s shows the sign-in page without a single network call", async (path) => {
    vi.resetModules();
    vi.stubEnv("VITE_API_MODE", "live");
    vi.stubEnv("VITE_SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("VITE_SUPABASE_ANON_KEY", "x");
    const fetched = vi.fn(async () => new Response("{}", { status: 401 }));
    vi.stubGlobal("fetch", fetched);
    document.body.innerHTML = '<div id="root"></div>';
    window.history.pushState({}, "", path);

    await import("./main.jsx");

    expect(await screen.findByRole("heading", { name: "Seller sign in" }, { timeout: 20_000 })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");
    // Long enough for anything started at load or on idle to have gone out.
    await new Promise((r) => setTimeout(r, 2500));
    expect(fetched).not.toHaveBeenCalled();
    // Supabase is about half the code: a visitor who has not started signing in never loads it.
    expect(createClient).not.toHaveBeenCalled();
  }, 40_000);
});
