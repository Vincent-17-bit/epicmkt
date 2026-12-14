import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { resetCurrencyForTests } from "@epicmkt/shared";
import CurrencyChip from "./CurrencyChip.jsx";
import PriceInput from "./PriceInput.jsx";
import { setEntryCurrency } from "../lib/priceEntry.js";
import { useState } from "react";

const Box = ({ start = "1290", signed = false }) => {
  const [v, setV] = useState(start);
  return (<><PriceInput data-testid="p" value={v} onValue={setV} signed={signed} /><output data-testid="stored">{v}</output></>);
};

describe("dashboard currency", () => {
  beforeEach(() => { cleanup(); resetCurrencyForTests(); setEntryCurrency("KES"); });
  it("switches between shillings and dollars from the header chip", () => {
    render(<CurrencyChip />);
    const usd = screen.getByRole("button", { name: /\$/ });
    expect(usd.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(usd);
    expect(usd.getAttribute("aria-pressed")).toBe("true");
  });
  it("a price box shows stored shillings in KES and converts dollars typed in USD, storing shillings", () => {
    render(<><CurrencyChip /><Box /></>);
    expect(screen.getByTestId("p").value).toBe("1290");
    fireEvent.click(screen.getByRole("button", { name: /\$/ }));
    expect(screen.getByTestId("p").value).toBe("10.00");
    fireEvent.change(screen.getByTestId("p"), { target: { value: "20" } });
    expect(screen.getByTestId("stored").textContent).toBe("2580");
  });
  it("keeps the sign of a difference when converting", () => {
    render(<><CurrencyChip /><Box start="-1290" signed /></>);
    fireEvent.click(screen.getByRole("button", { name: /\$/ }));
    expect(screen.getByTestId("p").value).toBe("-10.00");
    fireEvent.change(screen.getByTestId("p"), { target: { value: "-5" } });
    expect(screen.getByTestId("stored").textContent).toBe("-645");
  });
});
