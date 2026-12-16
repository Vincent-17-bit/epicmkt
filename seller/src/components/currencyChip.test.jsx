import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { formatKes, resetCurrencyForTests } from "@epicmkt/shared";
import CurrencyChip from "./CurrencyChip.jsx";
import ConvertedNote from "./ConvertedNote.jsx";
import { applyShopCurrency, getViewCurrency, setViewCurrency } from "../lib/priceEntry.js";

beforeEach(() => {
  localStorage.clear();
  resetCurrencyForTests();
  setViewCurrency(null);
  applyShopCurrency("KES");
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

describe("the header currency chip", () => {
  it("reads prices in dollars when $ is pressed, says so, and goes back", () => {
    render(<><CurrencyChip /><ConvertedNote /></>);
    expect(screen.queryByTestId("converted-note")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /US dollars/ }));
    expect(getViewCurrency()).toBe("USD");
    expect(formatKes(12900)).toBe("USD 100");
    expect(screen.getByTestId("converted-note").textContent).toMatch(/converted from your KES prices/);
    fireEvent.click(screen.getByRole("button", { name: "Back to KES" }));
    expect(formatKes(12900)).toBe("KES 12,900");
    expect(screen.queryByTestId("converted-note")).toBeNull();
  });

  it("marks the current choice with aria-pressed", () => {
    render(<CurrencyChip />);
    expect(screen.getByRole("button", { name: "KES" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: /US dollars/ }));
    expect(screen.getByRole("button", { name: /US dollars/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "KES" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("does not switch while something typed is unsaved, and says to save first", () => {
    const dirty = document.createElement("span");
    dirty.setAttribute("data-dirty", "");
    document.body.appendChild(dirty);
    render(<CurrencyChip />);
    fireEvent.click(screen.getByRole("button", { name: /US dollars/ }));
    expect(getViewCurrency()).toBe("KES");
    expect(screen.getByTestId("currency-blocked").textContent).toMatch(/Save or discard/);
    dirty.remove();
    fireEvent.click(screen.getByRole("button", { name: /US dollars/ }));
    expect(getViewCurrency()).toBe("USD");
    expect(screen.queryByTestId("currency-blocked")).toBeNull();
  });
});
