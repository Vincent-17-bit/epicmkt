import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { configureAxe } from "vitest-axe";
import Delivery, { directionsHref } from "./Delivery.jsx";
import { useDeliveryChoice } from "../../stores/deliveryChoice.js";

const axe = configureAxe({ rules: { "color-contrast": { enabled: false } } });
const shop = { id: "b1", name: "Aqua Fresh", area: "Milimani", lat: -0.1021, lng: 34.7523 };
const mount = (seller, item) => render(<Delivery ctx={{ seller, item }} />);
const delivers = { ...shop, delivery: { offers: true } };
const pickup = { ...shop, delivery: { offers: false } };

beforeEach(() => {
  localStorage.clear();
  useDeliveryChoice.setState({ choice: {} });
});
afterEach(cleanup);

describe("Delivery says delivered or pickup, and nothing about cost", () => {
  it("a shop that delivers says so and offers the choice", async () => {
    mount(delivers);
    expect(screen.getByText("Delivery available")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("Deliver to me"));
    expect(useDeliveryChoice.getState().choice.b1).toBe("delivery");
    expect(screen.getByLabelText("Deliver to me")).toBeChecked();
  });

  it("a shop that does not deliver says no delivery, where to collect and a directions link", () => {
    mount(pickup);
    expect(screen.getByText("No delivery")).toBeInTheDocument();
    expect(screen.getByText("Pick up from Aqua Fresh, Milimani")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Directions/ })).toHaveAttribute("href", expect.stringContaining("destination=-0.1021,34.7523"));
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("an item set to pickup only says so even when the shop delivers", () => {
    mount(delivers, { deliveryOverride: { mode: "none" } });
    expect(screen.getByText("Pickup only")).toBeInTheDocument();
    expect(screen.queryByText("Delivery available")).toBeNull();
  });

  it("an item set to delivered says so even when the shop does not deliver", () => {
    mount(pickup, { deliveryOverride: { mode: "custom" } });
    expect(screen.getByText("Delivery available")).toBeInTheDocument();
  });

  it("shows nothing when the page has no delivery data at all", () => {
    const { container } = mount(shop);
    expect(container).toBeEmptyDOMElement();
  });

  it("never shows a price, a distance or a location button", () => {
    const { container } = mount({ ...delivers, delivery: { offers: true, fee: 150, radiusKm: 8, minOrder: 500 } });
    expect(container.textContent).not.toMatch(/KES|km|minimum|location/i);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("has no accessibility violations in either state", async () => {
    for (const seller of [delivers, pickup]) {
      const { container } = mount(seller);
      const r = await axe(container);
      expect(r.violations.filter((v) => ["serious", "critical"].includes(v.impact)).map((v) => v.id)).toEqual([]);
      cleanup();
    }
  });
});

describe("directionsHref", () => {
  it("needs both coordinates", () => {
    expect(directionsHref({ lat: 1, lng: 2 })).toBe("https://www.google.com/maps/dir/?api=1&destination=1,2");
    expect(directionsHref({ lat: 1 })).toBeNull();
    expect(directionsHref(null)).toBeNull();
  });
});
