import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProductTile } from "./index.js";

const OVERSEAS = { ships: true, countries: ["UG", "TZ"] };
const item = (business, over = {}) => ({
  id: "i1",
  name: "Chapati and beans",
  imageUrl: "/p.jpg",
  availability: "available",
  pricing: { regularPrice: 150, salePrice: 150, savings: 0, discountPercent: 0 },
  flash: null,
  business: { name: "Mama Pima Kitchen", ...business },
  ...over
});
const ways = () => screen.queryAllByRole("group", { name: "Ways to get it" }).flatMap((g) => [...g.querySelectorAll(":scope > [data-way]")].map((n) => n.getAttribute("title")));

describe("ProductTile delivery icons", () => {
  it("shows only the pin for a pickup-only shop", () => {
    render(<ProductTile item={item({ delivery: { offers: false } })} href="/x" />);
    expect(ways()).toEqual(["Pickup"]);
  });

  it("shows truck, plane and pin for a shop with local dispatch, overseas and pickup", () => {
    render(<ProductTile item={item({ delivery: { offers: true, overseas: OVERSEAS } })} href="/x" />);
    expect(ways()).toEqual(["Local dispatch", "Ships overseas", "Pickup"]);
  });

  it("shows only the pin for an item marked pickup only, whatever its shop offers", () => {
    render(<ProductTile item={item({ delivery: { offers: true, overseas: OVERSEAS } }, { deliveryOverride: { mode: "none" } })} href="/x" />);
    expect(ways()).toEqual(["Pickup"]);
  });

  it("draws nothing when the shop's setting did not reach the card, and never inside the link's own name for a store that is long", () => {
    render(<ProductTile item={item({ name: "A Very Long Store Name ".repeat(12) })} href="/x" />);
    expect(ways()).toEqual([]);
  });

  it("can be switched off for a listing that is not a product", () => {
    render(<ProductTile item={item({ delivery: { offers: true } })} href="/x" fulfilment={false} />);
    expect(ways()).toEqual([]);
  });
});
