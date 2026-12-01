import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ItemCard, ProductTile } from "./index.js";

const item = (over = {}) => ({
  id: "i1",
  name: "Pishori rice",
  unit: "sack",
  imageUrl: "/p.jpg",
  availability: "available",
  pricing: { regularPrice: 3000, salePrice: 3000, savings: 0, discountPercent: 0 },
  flash: null,
  business: { name: "Jirani Supermarket", verified: false, featured: false },
  ...over
});

describe("quantity tiers on cards", () => {
  it("the tile says From and shows the lowest tier price per unit", () => {
    render(<ProductTile item={item({ tierFrom: { price: 2600, minQty: 10 } })} href="/x" />);
    expect(screen.getByRole("link")).toHaveTextContent(/From\s*KES\s?2,600\/sack/);
  });

  it("the card says From and shows the lowest tier price per unit", () => {
    render(<ItemCard item={item({ tierFrom: { price: 2600, minQty: 10 } })} />);
    expect(screen.getByRole("button")).toHaveTextContent(/From\s*KES\s?2,600\/sack/);
  });

  it("without tiers, or with a tier that is not lower, the unit price stays the headline", () => {
    for (const tierFrom of [undefined, null, { price: 3000, minQty: 1 }, { price: 3400, minQty: 5 }]) {
      const { unmount } = render(<ItemCard item={item({ tierFrom })} />);
      expect(screen.getByRole("button")).not.toHaveTextContent("From");
      expect(screen.getByRole("button")).toHaveTextContent(/KES\s?3,000/);
      unmount();
      const tile = render(<ProductTile item={item({ tierFrom })} href="/x" />);
      expect(screen.getByRole("link")).not.toHaveTextContent("From");
      tile.unmount();
    }
  });
});
