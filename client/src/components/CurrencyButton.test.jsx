import { afterEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { formatKes, resetCurrencyForTests, setKesPerUsd } from "@epicmkt/shared";
import CurrencyButton from "./CurrencyButton.jsx";
import CurrencyNote from "./CurrencyNote.jsx";
import { useCurrencyStore } from "../stores/currency.js";

afterEach(() => {
  useCurrencyStore.getState().setCode("KES");
  resetCurrencyForTests();
  localStorage.clear();
});

describe("CurrencyButton", () => {
  it("shows the current currency, and one tap switches prices to dollars and back", () => {
    setKesPerUsd(100);
    render(<><CurrencyButton /><CurrencyNote /></>);
    expect(screen.getByRole("button", { name: "Prices in KES. Switch to USD" })).toHaveTextContent("KES");
    expect(screen.queryByText(/approximate rate/)).not.toBeInTheDocument();
    expect(formatKes(2500)).toBe("KES 2,500");
    fireEvent.click(screen.getByRole("button", { name: "Prices in KES. Switch to USD" }));
    expect(screen.getByRole("button", { name: "Prices in USD. Switch to KES" })).toHaveTextContent("USD");
    expect(formatKes(2500)).toBe("USD 25");
    expect(screen.getByText(/approximate rate/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Rates by Exchange Rate API" })).toBeInTheDocument();
    expect(localStorage.getItem("epicmkt.currency")).toBe("USD");
    fireEvent.click(screen.getByRole("button", { name: "Prices in USD. Switch to KES" }));
    expect(formatKes(2500)).toBe("KES 2,500");
  });
});
