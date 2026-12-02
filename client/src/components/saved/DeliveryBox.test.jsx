import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { deliveryInfo, deliveryQuote, deliveryReach } from "@epicmkt/shared";
import DeliveryBox, { deliveryText } from "./DeliveryBox.jsx";
import { useDeliveryChoice } from "../../stores/deliveryChoice.js";
import { deliveryLines, orderMessage, listMessage } from "../../lib/itemView.js";

const shop = { lat: -0.0917, lng: 34.768, delivery: { offers: true, bands: [{ upToKm: 10, fee: 100 }, { upToKm: 25, fee: 150 }], minOrder: 500, radiusKm: 25 } };
const make = (roadKm, subtotal = null, origin = { lat: -0.1, lng: 34.8 }) => {
  const info = deliveryInfo(shop);
  const reach = roadKm === undefined ? { status: "unknown" } : { status: "inside", distanceKm: roadKm, fee: info.bands.find((b) => roadKm <= b.upToKm).fee, band: 0 };
  return { info, reach, quote: deliveryQuote(info, reach, subtotal), origin };
};

describe("Saved drawer delivery box", () => {
  beforeEach(() => useDeliveryChoice.setState({ choice: {}, subtotal: null }));

  it("says the fee for the band the buyer is in", () => {
    render(<DeliveryBox businessId="b1" delivery={make(18)} />);
    expect(screen.getByText("Delivers to you, KES 150")).toBeTruthy();
  });

  it("says pick up only when outside every area", () => {
    const d = make(18);
    const outside = { ...d, quote: deliveryQuote(d.info, { status: "outside", distanceKm: 900 }, null) };
    render(<DeliveryBox businessId="b1" delivery={outside} />);
    expect(screen.getByText("Pick up only")).toBeTruthy();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("with no location shows a fee-from line, not a promise", () => {
    const d = make(undefined);
    expect(deliveryText(d)).toBe("Delivery from KES 100");
  });

  it("an unmet minimum is one clear line and the choice stays usable", () => {
    render(<DeliveryBox businessId="b1" delivery={make(18, 200)} />);
    expect(screen.getByText(/Add KES 300 more to reach the delivery minimum/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Deliver to me"));
    expect(useDeliveryChoice.getState().choice.b1).toBe("delivery");
  });

  it("the drawer line, the message and the item page agree on the fee", () => {
    const d = make(18, 800);
    const fee = d.quote.fee;
    const lines = deliveryLines({ fee, place: "Chulaimbo", distanceKm: d.quote.distanceKm }, 800);
    expect(deliveryText(d)).toBe(`Delivers to you, KES ${fee}`);
    expect(lines[0]).toContain("Delivery to Chulaimbo");
    expect(lines[0]).toContain("150");
    expect(lines[1]).toContain("950");
    const item = { name: "Rice", kind: "good" };
    const order = { qty: 1, unit: 800, total: 800 };
    expect(orderMessage({ item, order, delivery: { fee, place: "Chulaimbo", distanceKm: 18 } })).toContain(lines[0]);
    expect(orderMessage({ item, order })).not.toContain("Delivery to");
    expect(listMessage({ business: { name: "S" }, lines: [{ name: "Rice", qty: 1, unitPrice: 800, total: 800 }], delivery: { fee, place: "Chulaimbo", distanceKm: 18 } })).toContain(lines[0]);
  });
});
