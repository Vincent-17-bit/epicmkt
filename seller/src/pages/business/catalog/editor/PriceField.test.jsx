// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setKesPerUsd, resetCurrencyForTests } from "@epicmkt/shared";
import PriceField, { PriceCurrencySwitch } from "./PriceField.jsx";
import { setEntryCurrency } from "../../../../lib/priceEntry.js";

function Harness({ start = "", seen }) {
  const [v, setV] = useState(start);
  seen.current = v;
  return (
    <>
      <PriceCurrencySwitch />
      <PriceField name="price" label="Price" value={v} onValue={setV} inputMode="decimal" />
    </>
  );
}

beforeEach(() => {
  localStorage.clear();
  resetCurrencyForTests();
  setKesPerUsd(129);
  setEntryCurrency("KES");
});

describe("PriceField", () => {
  it("keeps shillings as typed, with cents, and shows the dollar readout", async () => {
    const seen = { current: "" };
    render(<Harness seen={seen} />);
    await userEvent.type(screen.getByLabelText("Price (KES)"), "50.40");
    expect(seen.current).toBe("50.40");
    expect(screen.getByText(/≈ USD 0\.39/)).toBeTruthy();
  });

  it("converts dollars typed to shillings to store, and shows the shilling readout", async () => {
    const seen = { current: "" };
    render(<Harness seen={seen} />);
    await userEvent.click(screen.getByRole("button", { name: "USD" }));
    await userEvent.type(screen.getByLabelText("Price (USD)"), "10");
    expect(seen.current).toBe("1290");
    expect(screen.getByText(/≈ KES 1,290/)).toBeTruthy();
  });

  it("shows a stored shilling price in dollars when dollars are chosen", async () => {
    const seen = { current: "" };
    render(<Harness seen={seen} start="1290" />);
    await userEvent.click(screen.getByRole("button", { name: "USD" }));
    expect(screen.getByLabelText("Price (USD)").value).toBe("10.00");
  });
});
