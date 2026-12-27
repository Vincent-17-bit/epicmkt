import { describe, expect, it } from "vitest";
import { orderFor } from "./CardOrder.jsx";

const item = {
  id: "i1",
  name: "Energy drink",
  kind: "product",
  business: { id: "b1", slug: "duka", name: "Duka", whatsapp: "254700000000" },
  images: [{ id: "m1", url: "https://x.example/classic.jpg" }, { id: "m2", url: "https://x.example/sugarfree.jpg" }],
  options: [{ key: "type", label: "Type", values: [{ id: "classic", label: "Classic", mediaId: "m1" }, { id: "sugarfree", label: "Sugarfree", mediaId: "m2" }] }],
  optionVariants: [{ id: "v1", choice: { type: "classic" }, price: 200, status: "available" }, { id: "v2", choice: { type: "sugarfree" }, price: 220, status: "available" }],
  defaultVariantId: "v2",
  pricing: { salePrice: 200, regularPrice: 200 }
};

describe("a card's WhatsApp order", () => {
  it("takes the seller's usual option: its photo, its name and a link to it", () => {
    const order = orderFor(item);
    expect(order.rows[0].image).toContain("sugarfree.jpg");
    expect(order.rows[0].specs).toEqual([{ label: "Type", value: "Sugarfree" }]);
    expect(order.caption).toContain("(Sugarfree)");
    expect(order.caption).not.toContain("http");
    expect(decodeURIComponent(order.textHref)).toContain("/b/duka/i/i1?v=sugarfree");
  });
});
