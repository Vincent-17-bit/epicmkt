import { afterEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { formatKes, resetCurrencyForTests, setKesPerUsd } from "@epicmkt/shared";
import CurrencySwitch from "./CurrencySwitch.jsx";
import { useCurrencyStore } from "../stores/currency.js";

afterEach(() => {
  useCurrencyStore.getState().setCode("KES");
  resetCurrencyForTests();
  localStorage.clear();
});

describe("CurrencySwitch", () => {
  it("starts in shillings and switches prices to dollars and back", () => {
    setKesPerUsd(100);
    render(<CurrencySwitch />);
    expect(screen.getByRole("button", { name: "KES" })).toHaveAttribute("aria-pressed", "true");
    expect(formatKes(2500)).toBe("KES 2,500");
    fireEvent.click(screen.getByRole("button", { name: "USD" }));
    expect(screen.getByRole("button", { name: "USD" })).toHaveAttribute("aria-pressed", "true");
    expect(formatKes(2500)).toBe("USD 25");
    expect(screen.getByText(/approximate rate/)).toBeInTheDocument();
    expect(localStorage.getItem("epicmkt.currency")).toBe("USD");
    fireEvent.click(screen.getByRole("button", { name: "KES" }));
    expect(formatKes(2500)).toBe("KES 2,500");
  });
});
