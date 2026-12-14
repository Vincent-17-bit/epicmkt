// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { resetCurrencyForTests, setKesPerUsd } from "@epicmkt/shared";
import PriceField from "./PriceField.jsx";
import { applyShopCurrency } from "../../../../lib/priceEntry.js";

function Harness({ seen }) {
  const [v, setV] = useState("");
  seen.current = v;
  return (
    <QueryClientProvider client={new QueryClient()}>
      <PriceField name="price" label="Price" value={v} onValue={setV} inputMode="decimal" />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  resetCurrencyForTests();
  setKesPerUsd(129);
  applyShopCurrency("KES");
});

describe("PriceField", () => {
  it("stores shillings exactly as typed, with cents, and reads out dollars", async () => {
    const seen = { current: "" };
    render(<Harness seen={seen} />);
    await userEvent.type(screen.getByLabelText("Price (KES)"), "50.40");
    expect(seen.current).toBe("50.40");
    expect(screen.getByText(/≈ USD 0\.39/)).toBeTruthy();
  });

  it("stores dollars exactly as typed for a USD shop, and reads out shillings", async () => {
    applyShopCurrency("USD");
    const seen = { current: "" };
    render(<Harness seen={seen} />);
    await userEvent.type(screen.getByLabelText("Price (USD)"), "10.25");
    expect(seen.current).toBe("10.25");
    expect(screen.getByText(/≈ KES 1,322\.25/)).toBeTruthy();
  });
});
