import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import ItemShipping, { SHIPPING_EMPTY, shippingPreview } from "./ItemShipping.jsx";

const shop = { ships: true, countries: ["ZA", "IN"], note: "" };
function Harness({ shop: s = shop, start = SHIPPING_EMPTY, spy }) {
  const [v, setV] = useState(start);
  return <ItemShipping value={v} shop={s} onChange={(x) => { spy?.(x); setV(x); }} />;
}

describe("where can this item go", () => {
  it("Kenya only shows the caution card (Kensalt)", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByText("Kenya only"));
    expect(screen.getByLabelText("How buyers see this").textContent).toMatch(/Sold in Kenya only/);
  });

  it("not to some countries offers only the shop's countries and shows the warning card", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByText("Not to some countries"));
    expect(screen.getByRole("radio", { name: /Not to some countries/ }).checked).toBe(true);
    expect(screen.queryByRole("checkbox", { name: "Brazil" })).toBeNull();
    await user.click(screen.getByText("South Africa"));
    expect(screen.getByLabelText("How buyers see this").textContent).toMatch(/Not available in South Africa/);
  });

  it("that choice is off, with the reason, when the shop does not ship overseas", () => {
    render(<Harness shop={null} />);
    expect(screen.getByRole("radio", { name: /Not to some countries/ }).disabled).toBe(true);
    expect(screen.getByText(/does not ship overseas yet/)).toBeTruthy();
    expect(screen.getByRole("radio", { name: /Kenya only/ }).disabled).toBe(false);
  });

  it("no preview when nothing is said and the shop does not ship", () => {
    expect(shippingPreview(SHIPPING_EMPTY, null)).toBeNull();
    expect(shippingPreview(SHIPPING_EMPTY, shop).tone).toBe("info");
  });
});
