import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { formatKes, resetCurrencyForTests } from "@epicmkt/shared";
import CurrencyChip, { ConvertedNote } from "./CurrencyChip.jsx";
import { getAdminView, refreshRate, resetAdminViewForTests, setAdminView } from "../lib/displayCurrency.js";

beforeEach(() => {
  localStorage.clear();
  resetCurrencyForTests();
  resetAdminViewForTests();
});
afterEach(cleanup);

describe("the admin currency chip", () => {
  it("starts as saved, reads everything in dollars or shillings on request, and remembers it", () => {
    render(<><CurrencyChip /><ConvertedNote /></>);
    expect(screen.getByRole("button", { name: "As saved" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByTestId("converted-note")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /US dollars/ }));
    expect(getAdminView()).toBe("USD");
    expect(formatKes(12900)).toBe("USD 100");
    expect(screen.getByTestId("converted-note").textContent).toMatch(/payments are made in KES/);
    expect(localStorage.getItem("epicmkt.admin.viewCurrency")).toBe("USD");
    fireEvent.click(screen.getByRole("button", { name: "Show each shop as saved" }));
    expect(getAdminView()).toBe("own");
    expect(formatKes(12900)).toBe("KES 12,900");
  });

  it("the phone button cycles saved, KES, dollars", () => {
    render(<CurrencyChip />);
    const cycle = screen.getByTestId("currency-cycle");
    fireEvent.click(cycle);
    expect(getAdminView()).toBe("KES");
    fireEvent.click(cycle);
    expect(getAdminView()).toBe("USD");
    fireEvent.click(cycle);
    expect(getAdminView()).toBe("own");
  });

  it("KES keeps shillings as they are", () => {
    render(<CurrencyChip />);
    fireEvent.click(screen.getByRole("button", { name: "KES" }));
    expect(getAdminView()).toBe("KES");
    expect(formatKes(12900)).toBe("KES 12,900");
  });

  it("asks before switching when the page has unsaved typing, and stays put on no", () => {
    const answer = vi.fn(() => false);
    render(<CurrencyChip confirmLeave={answer} />);
    fireEvent.click(screen.getByRole("button", { name: /US dollars/ }));
    expect(answer).toHaveBeenCalled();
    expect(getAdminView()).toBe("own");
  });

  it("takes today's rate and keeps the old one when the lookup fails", async () => {
    setAdminView("own");
    const ok = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ kesPerUsd: 131 }) });
    expect(await refreshRate({ fetcher: ok, now: 1000 })).toBe(131);
    localStorage.clear();
    const bad = vi.fn().mockResolvedValue({ ok: false });
    expect(await refreshRate({ fetcher: bad, now: 2000 })).toBeNull();
    const down = vi.fn().mockRejectedValue(new Error("offline"));
    expect(await refreshRate({ fetcher: down, now: 3000 })).toBeNull();
  });
});
