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
    await user.selectOptions(screen.getByLabelText("Ships to"), "kenya");
    expect(screen.getAllByLabelText("How buyers see this").map((e) => e.textContent).join(" ")).toMatch(/Sold in Kenya only/);
  });

  it("not to some countries offers only the shop's countries and shows the warning card", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.selectOptions(screen.getByLabelText("Ships to"), "some");
    expect(screen.queryByRole("checkbox", { name: "Brazil" })).toBeNull();
    await user.click(screen.getByText("South Africa"));
    expect(screen.getAllByLabelText("How buyers see this").map((e) => e.textContent).join(" ")).toMatch(/Not available in South Africa/);
  });

  it("that choice is off, with the reason, when the shop does not ship overseas", () => {
    render(<Harness shop={null} />);
    expect(screen.getByRole("option", { name: "Not to some countries" }).disabled).toBe(true);
    expect(screen.getByText(/does not ship overseas yet/)).toBeTruthy();
    expect(screen.getByRole("option", { name: "Kenya only" }).disabled).toBe(false);
  });

  it("no preview when nothing is said and the shop does not ship", () => {
    expect(shippingPreview(SHIPPING_EMPTY, null)).toEqual([]);
    expect(shippingPreview(SHIPPING_EMPTY, shop)[0].title).toBe("Ships to South Africa, India");
    expect(shippingPreview({ localOnly: false, blocked: ["ZA"] }, shop).map((p) => p.title)).toEqual(["Ships to India", "Not available in South Africa"]);
  });
});
