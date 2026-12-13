import { afterEach, describe, expect, it } from "vitest";
import userEvent from "@testing-library/user-event";
import { cleanup, render, screen } from "@testing-library/react";
import { configureAxe } from "vitest-axe";
import Delivery, { FulfilmentChips, directionsHref } from "./Delivery.jsx";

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

  it("a shop that does not deliver says None for delivery and where to collect", () => {
    mount(pickup);
    expect(screen.getAllByText("Milimani").length).toBeGreaterThan(0);
    expect(screen.getAllByText("None")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Directions" })).toHaveAttribute("href", directionsHref(shop));
    expect(screen.getByRole("link", { name: "View larger map" }).getAttribute("href")).toMatch(/openstreetmap\.org/);
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("an item set to pickup only says so even when the shop delivers", () => {
    mount(delivers, { deliveryOverride: { mode: "none" } });
    expect(screen.getAllByText("Milimani").length).toBeGreaterThan(0);
    expect(screen.queryByText("Available")).toBeNull();
  });

  it("an item set to delivered says so even when the shop does not deliver", () => {
    mount(pickup, { deliveryOverride: { mode: "custom" } });
    expect(screen.getByText("Available")).toBeInTheDocument();
    expect(screen.queryByText("Pickup")).toBeNull();
  });

  it("a shop that set nothing shows no delivery rows and says no overseas shipment", () => {
    const { container } = mount(shop);
    expect(container.querySelectorAll("[data-row]")).toHaveLength(1);
    expect(screen.getByText("Overseas shipment")).toBeInTheDocument();
    expect(screen.getByText("None")).toBeInTheDocument();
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

  it("lists delivery, pickup and the overseas countries as three rows, in plain text", () => {
    const { container } = mount(abroad);
    expect(screen.getByText("Available")).toBeInTheDocument();
    expect(screen.getByText(/India, United Arab Emirates, United Kingdom/)).toBeInTheDocument();
    expect(screen.getByText("Courier, 5 to 10 days")).toBeInTheDocument();
    expect(container.querySelectorAll("[data-row]")).toHaveLength(3);
  });

  it("long country lists collapse and open on request", async () => {
    mount({ ...abroad, delivery: { offers: true, overseas: { ships: true, countries: ["IN", "AE", "GB", "US", "CA", "AU", "DE", "FR"] } } });
    expect(screen.queryByText(/Germany/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "+3 more" }));
    expect(screen.getByText(/Germany/)).toBeInTheDocument();
  });

  it("exclusions sit under the same row", () => {
    mount(abroad, { blockedCountries: ["IN"] });
    expect(screen.getByText("Except India")).toBeInTheDocument();
  });

  it("pickup and overseas sit together when the shop does not deliver", () => {
    mount({ ...abroad, delivery: { ...abroad.delivery, offers: false } });
    expect(screen.getByText("Milimani")).toBeInTheDocument();
    expect(screen.getByText("Overseas shipment")).toBeInTheDocument();
  });

  it("an item limited to Kenya says so", () => {
    mount(abroad, { localOnly: true });
    expect(screen.getByText("Kenya only")).toBeInTheDocument();
  });

  it("an item limited to the shop's own country names that country", () => {
    mount({ ...abroad, delivery: { ...abroad.delivery, country: "UG" } }, { localOnly: true });
    expect(screen.getByText("Uganda only")).toBeInTheDocument();
  });
});

describe("fulfilment chips", () => {
  const abroad = { ...shop, delivery: { offers: true, overseas: { ships: true, countries: ["IN", "AE", "GB"] } } };

  it("show delivery, pickup and overseas at a glance", () => {
    render(<FulfilmentChips ctx={{ seller: abroad }} />);
    expect(screen.getByText("Local dispatch")).toBeInTheDocument();
    expect(screen.getByText("Pickup · Milimani")).toBeInTheDocument();
    expect(screen.getByText("Overseas shipment · 3 countries")).toBeInTheDocument();
  });

  it("the store shows dispatch and pickup even when the seller set nothing", () => {
    render(<FulfilmentChips ctx={{ seller: shop, store: true }} />);
    expect(screen.getByText("No local dispatch")).toBeInTheDocument();
    expect(screen.getByText("Pickup · Milimani")).toBeInTheDocument();
    expect(screen.getByText("No overseas shipment")).toBeInTheDocument();
  });

  it("say so plainly when nothing is offered", () => {
    render(<FulfilmentChips ctx={{ seller: { ...shop, delivery: { offers: false } } }} />);
    expect(screen.getByText("No local dispatch")).toBeInTheDocument();
    expect(screen.getByText("No overseas shipment")).toBeInTheDocument();
  });
});
