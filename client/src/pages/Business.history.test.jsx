import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Business from "./Business.jsx";

const biz = {
  id: "b_001",
  slug: "fade-kings",
  name: "Fade Kings",
  category: { singular: "Barbershop", name: "Barbershops" },
  area: "Maseno",
  county: "Kisumu",
  hours: [],
  offers: [],
  gallery: [],
  socials: {},
  attributes: {},
  services: [
    { id: "fade", name: "Fade", priceKes: 300, section: "Cuts" },
    { id: "kids", name: "Kids cut", priceKes: 100, section: "Cuts" }
  ]
};

vi.mock("../api/index.js", () => ({ getBusiness: vi.fn(async () => biz), logContactEvent: vi.fn(), reportBusiness: vi.fn() }));
vi.mock("../components/flash/FlashStrip.jsx", () => ({ default: () => null }));
vi.mock("../components/item/TemplateDetails.jsx", () => ({ default: () => null }));
vi.mock("../components/info/QrCode.jsx", () => ({ default: () => null }));
vi.mock("../components/layout/PageBreadcrumbs.jsx", () => ({ default: () => <nav aria-label="page trail" /> }));

function Probe() {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  return (
    <div>
      <p data-testid="loc">{`${pathname}${search}|${JSON.stringify(state)}`}</p>
      <button onClick={() => navigate(-1)}>back</button>
    </div>
  );
}

const mount = (entries, index) =>
  render(
    <MemoryRouter initialEntries={entries} initialIndex={index}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Probe />
        <Routes>
          <Route path="/b/:slug" element={<Business />} />
          <Route path="*" element={null} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>
  );

const loc = () => screen.getByTestId("loc").textContent;

describe("Business items open as pages", () => {
  it("a product card goes to the product's own page, and back returns to the store", async () => {
    const user = userEvent.setup();
    mount(["/", "/b/fade-kings"], 1);
    await user.click(await screen.findByRole("link", { name: /^Fade/ }));
    expect(loc()).toBe("/b/fade-kings/i/fade|null");
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByText("back"));
    expect(loc()).toBe("/b/fade-kings|null");
  });

  it("an older ?item= link lands on the product's page, keeping the chosen option", async () => {
    mount(["/b/fade-kings?item=fade&v=grey.256"], 0);
    await screen.findByTestId("loc");
    await vi.waitFor(() => expect(loc()).toBe("/b/fade-kings/i/fade?v=grey.256|null"));
  });
});
