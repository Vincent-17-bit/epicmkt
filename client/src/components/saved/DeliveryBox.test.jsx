import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DeliveryBox from "./DeliveryBox.jsx";
import { groupDelivery } from "./model.js";
import { deliveryLines } from "../../lib/itemView.js";
import { useDeliveryChoice } from "../../stores/deliveryChoice.js";

const line = (name, deliveryOverride = null) => ({ name, deliveryOverride });
const delivers = { delivery: { offers: true } };
const pickup = { delivery: { offers: false } };

beforeEach(() => {
  localStorage.clear();
  useDeliveryChoice.setState({ choice: {} });
});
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
  it("offers the choice when something is delivered and names what is collected", async () => {
    const sofa = line("Sofa", { mode: "none" });
    render(<DeliveryBox businessId="b1" delivery={groupDelivery([sofa, line("Rice")], delivers)} />);
    expect(screen.getByRole("group", { name: "How to get it" })).toBeInTheDocument();
    expect(screen.getByText("Pick up only: Sofa")).toBeInTheDocument();
    expect(screen.getByLabelText("Deliver")).not.toBeChecked();
    await userEvent.click(screen.getByLabelText("Deliver"));
    expect(useDeliveryChoice.getState().choice.b1).toBe("delivery");
    expect(screen.getByLabelText("Deliver")).toBeChecked();
    await userEvent.click(screen.getByLabelText("Pick up"));
    expect(useDeliveryChoice.getState().choice.b1).toBe("pickup");
  });

  it("says pickup only, with no choice, when nothing in the basket is delivered", () => {
    render(<DeliveryBox businessId="b1" delivery={groupDelivery([line("A")], pickup)} />);
    expect(screen.getByText("Pick up only")).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("renders nothing without delivery data, and never shows a price", () => {
    const { container, rerender } = render(<DeliveryBox businessId="b1" delivery={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<DeliveryBox businessId="b1" delivery={groupDelivery([line("A")], delivers)} />);
    expect(container.textContent).not.toMatch(/KES|km/);
  });
});

describe("deliveryLines", () => {
  it("asks for delivery and names what will be collected", () => {
    expect(deliveryLines({ deliver: true, pickup: ["Sofa", "Bed"] })).toEqual(["Delivery: yes, please deliver to me", "I will collect: Sofa, Bed"]);
    expect(deliveryLines({ deliver: true, pickup: [] })).toEqual(["Delivery: yes, please deliver to me"]);
    expect(deliveryLines(null)).toEqual([]);
  });
});
