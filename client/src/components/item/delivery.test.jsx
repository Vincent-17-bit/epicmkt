import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { configureAxe } from "vitest-axe";
import Delivery, { directionsHref } from "./Delivery.jsx";

const axe = configureAxe({ rules: { "color-contrast": { enabled: false } } });
const shop = { id: "b1", name: "Aqua Fresh", area: "Milimani", lat: -0.1021, lng: 34.7523 };
const mount = (seller, item) => render(<Delivery ctx={{ seller, item }} />);
const delivers = { ...shop, delivery: { offers: true } };
const pickup = { ...shop, delivery: { offers: false } };

afterEach(cleanup);

describe("Delivery says delivered or pickup, and nothing about cost", () => {
  it("a shop that delivers says so, with no picker", () => {
    mount(delivers);
    expect(screen.getByText("Available")).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("a shop that does not deliver says pickup only, with where to collect, on one line", () => {
    mount(pickup);
    expect(screen.getByText("Pickup only · Milimani")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("an item set to pickup only says so even when the shop delivers", () => {
    mount(delivers, { deliveryOverride: { mode: "none" } });
    expect(screen.getByText("Pickup only · Milimani")).toBeInTheDocument();
    expect(screen.queryByText("Available")).toBeNull();
  });

  it("an item set to delivered says so even when the shop does not deliver", () => {
    mount(pickup, { deliveryOverride: { mode: "custom" } });
    expect(screen.getByText("Available")).toBeInTheDocument();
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

describe("delivery and overseas share one block", () => {
  const abroad = { ...shop, delivery: { offers: true, overseas: { ships: true, countries: ["IN", "AE", "GB"], note: "Courier, 5 to 10 days" } } };

  it("lists delivery and the overseas countries as two rows, in plain text", () => {
    const { container } = mount(abroad);
    expect(screen.getByText("Available")).toBeInTheDocument();
    expect(screen.getByText(/India, United Arab Emirates, United Kingdom/)).toBeInTheDocument();
    expect(screen.getByText("Courier, 5 to 10 days")).toBeInTheDocument();
    expect(container.querySelectorAll("[data-row]")).toHaveLength(2);
  });

  it("pickup only and overseas can sit together", () => {
    mount({ ...abroad, delivery: { ...abroad.delivery, offers: false } });
    expect(screen.getByText("Pickup only · Milimani")).toBeInTheDocument();
    expect(screen.getByText("Overseas shipment")).toBeInTheDocument();
  });

  it("an item limited to Kenya says so", () => {
    mount(abroad, { localOnly: true });
    expect(screen.getByText("Kenya only")).toBeInTheDocument();
  });
});
