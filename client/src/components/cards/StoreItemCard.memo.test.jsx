import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const drawn = vi.fn();
vi.mock("./ProductTile.jsx", () => ({ default: (props) => { drawn(props.item.id); return <div>{props.item.name}</div>; } }));

import StoreItemCard from "./StoreItemCard.jsx";

const svc = { id: "i1", name: "Day pass", priceKes: 400 };
const shop = { id: "b1", slug: "gym", name: "Gym", categoryId: "gyms" };

describe("StoreItemCard", () => {
  it("does not redraw when the store object is rebuilt with the same shop details", () => {
    drawn.mockClear();
    const { rerender } = render(<StoreItemCard svc={svc} business={{ ...shop, isOpen: true }} onSelect={() => {}} />);
    rerender(<StoreItemCard svc={svc} business={{ ...shop, isOpen: false, statusLine: "Closed" }} onSelect={() => {}} />);
    expect(drawn).toHaveBeenCalledTimes(1);
  });
  it("redraws when its product or the shop's name changes", () => {
    drawn.mockClear();
    const { rerender } = render(<StoreItemCard svc={svc} business={shop} />);
    rerender(<StoreItemCard svc={{ ...svc, name: "Pass" }} business={shop} />);
    rerender(<StoreItemCard svc={{ ...svc, name: "Pass" }} business={{ ...shop, name: "Gym 2" }} />);
    expect(drawn.mock.calls.length).toBeGreaterThanOrEqual(3);
  });
});
