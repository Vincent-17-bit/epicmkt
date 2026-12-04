import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import DeliveryBox from "./DeliveryBox.jsx";
import { groupDelivery } from "./model.js";

const line = (name, deliveryOverride = null) => ({ name, deliveryOverride });
const delivers = { delivery: { offers: true } };
const pickup = { delivery: { offers: false } };

afterEach(cleanup);

describe("groupDelivery", () => {
  it("follows the shop for items with no setting of their own", () => {
    const lines = [line("A"), line("B")];
    expect(groupDelivery(lines, delivers)).toEqual({ deliver: lines, pickup: [] });
    expect(groupDelivery(lines, pickup)).toEqual({ deliver: [], pickup: lines });
  });

  it("an item's own setting wins, so a basket splits into delivered and collected", () => {
    const sofa = line("Sofa", { mode: "none" });
    const cake = line("Cake", { mode: "custom" });
    const rice = line("Rice");
    expect(groupDelivery([sofa, cake, rice], delivers)).toEqual({ deliver: [cake, rice], pickup: [sofa] });
    expect(groupDelivery([sofa, cake, rice], pickup)).toEqual({ deliver: [cake], pickup: [sofa, rice] });
  });

  it("says nothing when no delivery data exists anywhere", () => {
    expect(groupDelivery([line("A")], {})).toBeNull();
    expect(groupDelivery([line("A", { mode: "none" })], {})).toEqual({ deliver: [], pickup: [expect.anything()] });
  });
});

describe("the Saved delivery box", () => {
  it("says delivery is available and names what is collected", () => {
    const sofa = line("Sofa", { mode: "none" });
    render(<DeliveryBox delivery={groupDelivery([sofa, line("Rice")], delivers)} />);
    expect(screen.getByText("Delivery available")).toBeInTheDocument();
    expect(screen.getByText("Pickup only: Sofa")).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("says pickup only when nothing in the basket is delivered", () => {
    render(<DeliveryBox delivery={groupDelivery([line("A")], pickup)} />);
    expect(screen.getByText("Pickup only")).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("renders nothing without delivery data, and never shows a price", () => {
    const { container, rerender } = render(<DeliveryBox delivery={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<DeliveryBox delivery={groupDelivery([line("A")], delivers)} />);
    expect(container.textContent).not.toMatch(/KES|km/);
  });
});
