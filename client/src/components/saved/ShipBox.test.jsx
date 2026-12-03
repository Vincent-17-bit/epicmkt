import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ShipBox from "./ShipBox.jsx";
import ShipNotice from "../item/ShipNotice.jsx";
import { useCountryStore } from "../../stores/country.js";
import { orderMessage } from "../../lib/itemView.js";

const shipper = { id: "s1", name: "Kensalt Ltd", delivery: { offers: false, overseas: { ships: true, countries: ["ZA", "IN"], note: "Courier, 5 to 10 days" } } };
const plain = { id: "s2", name: "Local Shop", delivery: { offers: true } };
const kensalt = { key: "k", name: "Kensalt", localOnly: true };
const rice = { key: "r", name: "Rice", localOnly: false, blockedCountries: [] };
const as = (code) => useCountryStore.setState({ chosen: code });

describe("overseas shipping, buyer side", () => {
  beforeEach(() => as(null));

  it("a shop that does not ship overseas shows nothing, on the item page and in the drawer", () => {
    as("ZA");
    const a = render(<ShipNotice ctx={{ seller: plain, item: rice }} />);
    expect(a.container.textContent).toBe("");
    const b = render(<ShipBox shop={plain} items={[rice]} />);
    expect(b.container.textContent).toBe("");
  });

  it("a shop that ships shows the chip and the countries it serves", () => {
    as("ZA");
    render(<ShipNotice ctx={{ seller: shipper, item: rice }} />);
    expect(screen.getByText("Ships to South Africa")).toBeTruthy();
    expect(screen.getByText("Courier, 5 to 10 days")).toBeTruthy();
    expect(screen.getByLabelText(/^Note: Ships to South Africa/)).toBeTruthy();
  });

  it("Kensalt is Kenya only: no chip, and South Africa is told it is not available", () => {
    as("ZA");
    render(<ShipNotice ctx={{ seller: shipper, item: kensalt }} />);
    expect(screen.queryByText("Ships overseas")).toBeNull();
    expect(screen.getByLabelText(/^Warning: Not available in South Africa/)).toBeTruthy();
    expect(screen.getByText(/You can still message the seller/)).toBeTruthy();
  });

  it("a Kenya only item in a shop that never ships overseas still tells a buyer abroad, and says Kenya only at home", () => {
    const local = { id: "s3", name: "Salt Shop", delivery: { offers: true } };
    as("ZA");
    const a = render(<ShipNotice ctx={{ seller: local, item: kensalt }} />);
    expect(screen.getByLabelText(/^Warning: Not available in South Africa/)).toBeTruthy();
    a.unmount();
    as("KE");
    render(<ShipNotice ctx={{ seller: local, item: kensalt }} />);
    expect(screen.getByLabelText(/^Check before buying: Sold in Kenya only/)).toBeTruthy();
  });

  it("a country the shop does not serve says so", () => {
    as("BR");
    render(<ShipNotice ctx={{ seller: shipper, item: rice }} />);
    expect(screen.getByText("This shop does not ship to Brazil")).toBeTruthy();
  });

  it("with no country known it asks, and picking one is remembered", () => {
    render(<ShipNotice ctx={{ seller: shipper, item: rice }} />);
    fireEvent.change(screen.getByLabelText("Your country"), { target: { value: "IN" } });
    expect(useCountryStore.getState().chosen).toBe("IN");
    expect(screen.getByText("Ships to India")).toBeTruthy();
  });

  it("the drawer names the saved item that cannot go there and agrees with the item page", () => {
    as("ZA");
    render(<ShipBox shop={shipper} items={[kensalt, rice]} />);
    expect(screen.getByText("Not available in South Africa: Kensalt")).toBeTruthy();
    expect(screen.getByText("Ships to South Africa")).toBeTruthy();
  });

  it("the message names the country only when the item may go there", () => {
    const item = { name: "Rice", kind: "good" };
    const order = { qty: 1, unit: 100, total: 100 };
    expect(orderMessage({ item, order, ship: { country: "South Africa" } })).toContain("Ship to: South Africa");
    expect(orderMessage({ item, order })).not.toContain("Ship to");
  });
});
