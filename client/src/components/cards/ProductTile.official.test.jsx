import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("../../api/officialStores.js", async (importActual) => {
  const actual = await importActual();
  return { ...actual, loadOfficialStores: async () => actual.officialFrom([{ business_id: "b-official", brand: null }, { business_id: "b-brands", brand: "Nike" }, { business_id: "b-items", item_id: "i-chosen" }]) };
});

import ProductTile from "./ProductTile.jsx";

const item = (businessId, brand) => ({
  id: "i1", brand, name: "Air shoe", imageUrl: "/p.jpg", availability: "available",
  pricing: { regularPrice: 100, salePrice: 100, savings: 0, discountPercent: 0 }, flash: null,
  business: { id: businessId, slug: "shop", name: "Shop" }
});
const show = (ui) => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>);
const none = async () => { await new Promise((r) => setTimeout(r, 50)); expect(screen.queryByText("Official store")).toBeNull(); };

describe("ProductTile official label", () => {
  it("labels every product of a shop that is official for all products", async () => {
    show(<ProductTile item={item("b-official", "Anything")} save={false} />);
    expect(await screen.findByText("Official store")).toBeInTheDocument();
  });
  it("leaves other shops alone", async () => {
    show(<ProductTile item={item("b-other", "Nike")} save={false} />);
    await none();
  });
  it("labels a listed brand of a shop official for some brands, ignoring case and spaces", async () => {
    show(<ProductTile item={item("b-brands", " nike ")} save={false} />);
    expect(await screen.findByText("Official store")).toBeInTheDocument();
  });
  it("labels a chosen product even when the card carries no brand", async () => {
    show(<ProductTile item={{ ...item("b-items", undefined), id: "i-chosen" }} save={false} />);
    expect(await screen.findByText("Official store")).toBeInTheDocument();
  });
  it("does not label other brands, or products with no brand, of that shop", async () => {
    show(<ProductTile item={item("b-brands", "Puma")} save={false} />);
    await none();
    show(<ProductTile item={item("b-brands", undefined)} save={false} />);
    await none();
  });
});
