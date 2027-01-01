import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ShipBox from "./ShipBox.jsx";
import Delivery from "../item/Delivery.jsx";

const shipper = { id: "s1", name: "Kensalt Ltd", delivery: { offers: false, overseas: { ships: true, countries: ["ZA", "IN", "QA"], note: "Courier, 5 to 10 days" } } };
const plain = { id: "s2", name: "Local Shop", delivery: { offers: true } };
const kensalt = { key: "k", name: "Kensalt", localOnly: true };
const rice = { key: "r", name: "Rice", blockedCountries: ["ZA"] };

describe("overseas shipping, as the seller set it", () => {
  it("a shop that does not ship overseas and set nothing shows nothing, on the item page and in the drawer", () => {
    const a = render(<Delivery ctx={{ seller: { id: "s3", name: "Bare" }, item: { name: "x" } }} />);
    expect(a.container.textContent).toBe("Delivery and pickupServicesFulfilled by BareOverseas shipmentNone");
    const b = render(<ShipBox shop={plain} items={[{ key: "x", name: "x" }]} />);
    expect(b.container.textContent).toBe("");
  });

  it("shows the countries the shop ships to and the seller's note", () => {
    render(<Delivery ctx={{ seller: shipper, item: { name: "Soap" } }} />);
    expect(screen.getByText("Overseas shipment")).toBeTruthy();
    expect(screen.getByText(/South Africa, India, Qatar/)).toBeTruthy();
    expect(screen.getByText("Courier, 5 to 10 days")).toBeTruthy();
  });

  it("Kenya only: one line, no countries", () => {
    render(<Delivery ctx={{ seller: shipper, item: kensalt }} />);
    expect(screen.getByText("Kenya only")).toBeTruthy();
    expect(screen.queryByText(/South Africa/)).toBeNull();
  });

  it("excluded countries leave the list and are named as not available", () => {
    render(<Delivery ctx={{ seller: shipper, item: rice }} />);
    expect(screen.getByText("India, Qatar")).toBeTruthy();
    expect(screen.getByText("Except South Africa")).toBeTruthy();
  });

  it("a Kenya only item in a shop that never ships overseas still says Kenya only", () => {
    render(<Delivery ctx={{ seller: plain, item: kensalt }} />);
    expect(screen.getByText("Kenya only")).toBeTruthy();
  });

  it("there is no country picker", () => {
    render(<Delivery ctx={{ seller: shipper, item: rice }} />);
    expect(screen.queryByLabelText("Your country")).toBeNull();
  });

  it("the drawer names the saved items that have a limit and agrees with the item page", () => {
    render(<ShipBox shop={shipper} items={[kensalt, rice, { key: "s", name: "Soap" }]} />);
    expect(screen.getByText("Ships to South Africa, India, Qatar")).toBeTruthy();
    expect(screen.getByText("Kensalt: Sold in Kenya only")).toBeTruthy();
    expect(screen.getByText("Rice: Not available in South Africa")).toBeTruthy();
  });
});
