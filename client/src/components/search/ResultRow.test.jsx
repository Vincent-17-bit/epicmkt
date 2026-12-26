import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ResultRow, { itemHref } from "./ResultRow.jsx";

const item = { id: "i1", name: "Cotton Tee", price: 100, imageUrl: null, images: [], business: { slug: "shop", name: "Shop" }, pricing: { final: 100, regular: 100 }, hasOptions: true };

const mount = (extra = {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ul>
          <ResultRow item={{ ...item, ...extra }} position={1} />
        </ul>
      </MemoryRouter>
    </QueryClientProvider>
  );

describe("ResultRow", () => {
  it("links to the item without a choice by default", () => {
    mount();
    expect(screen.getAllByRole("link").some((a) => a.getAttribute("href") === "/b/shop/i/i1")).toBe(true);
  });
  it("opens the closest variant when the search found a clear one", () => {
    mount({ variantParam: "red.l" });
    expect(screen.getAllByRole("link").some((a) => a.getAttribute("href") === "/b/shop/i/i1?v=red.l")).toBe(true);
  });
  it("builds the link from the value id", () => {
    expect(itemHref(item, "grey.256")).toBe("/b/shop/i/i1?v=grey.256");
  });
});
