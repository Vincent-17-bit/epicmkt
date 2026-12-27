import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const session = { user: { id: "u1", email: "owner@example.com" } };
const signOut = vi.fn(() => Promise.resolve({ error: null }));
const supabase = {
  auth: {
    getSession: () => Promise.resolve({ data: { session } }),
    // The library announces the saved session by itself; that must not get past the idle check.
    onAuthStateChange: (callback) => {
      callback("SIGNED_IN", session);
      return { data: { subscription: { unsubscribe() {} } } };
    },
    signOut,
  },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { user_id: "u1", role: "owner" }, error: null }) }) }) }),
};
vi.mock("../lib/supabaseClient.js", () => ({ supabase, isLive: true, configError: null }));

const { AuthProvider, useAuth } = await import("./AuthContext.jsx");
const { ACTIVITY_KEY, IDLE_LIMIT_MS } = await import("./idle.js");

function Status() {
  return <p>{useAuth().status}</p>;
}
const show = () => render(<QueryClientProvider client={new QueryClient()}><AuthProvider><Status /></AuthProvider></QueryClientProvider>);

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  signOut.mockClear();
});

describe("a saved session", () => {
  it("is ended when it sat unused longer than the idle limit", async () => {
    localStorage.setItem(ACTIVITY_KEY, String(Date.now() - IDLE_LIMIT_MS - 1000));
    show();
    expect(await screen.findByText("signedOut")).toBeInTheDocument();
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("is resumed when it was used recently", async () => {
    localStorage.setItem(ACTIVITY_KEY, String(Date.now() - 60_000));
    show();
    await waitFor(() => expect(screen.getByText("admin")).toBeInTheDocument());
    expect(signOut).not.toHaveBeenCalled();
  });
});
