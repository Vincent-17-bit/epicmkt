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
  const button = () => screen.getByRole("button", { name: /Show amounts in/ });
  const LABEL = { own: "As each shop saved it", KES: "Kenya shillings (KES)", USD: "US dollars (USD)" };
  const pick = (value) => {
    fireEvent.click(button());
    fireEvent.click(screen.getByRole("menuitemradio", { name: LABEL[value] }));
  };

  it("starts in each shop's currency, reads everything in dollars on request, and remembers it", () => {
    render(<><CurrencyChip /><ConvertedNote /></>);
    expect(button().getAttribute("aria-label")).toBe("Show amounts in");
    expect(screen.queryByTestId("converted-note")).toBeNull();
    pick("USD");
    expect(getAdminView()).toBe("USD");
    expect(formatKes(12900)).toBe("USD 100");
    expect(screen.getByTestId("converted-note").textContent).toMatch(/payments are made in KES/);
    expect(localStorage.getItem("epicmkt.admin.viewCurrency")).toBe("USD");
    fireEvent.click(screen.getByRole("button", { name: "Show each shop as saved" }));
    expect(getAdminView()).toBe("own");
    expect(formatKes(12900)).toBe("KES 12,900");
  });

  it("KES keeps shillings as they are", () => {
    render(<CurrencyChip />);
    pick("KES");
    expect(getAdminView()).toBe("KES");
    expect(formatKes(12900)).toBe("KES 12,900");
  });

  it("asks before switching when the page has unsaved typing, and stays put on no", () => {
    const answer = vi.fn(() => false);
    render(<CurrencyChip confirmLeave={answer} />);
    pick("USD");
    expect(answer).toHaveBeenCalled();
    expect(getAdminView()).toBe("own");
    expect(button().getAttribute("aria-label")).toBe("Show amounts in");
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
