import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { savedList } from "../../lib/savedList.js";
import { buildView, lineView } from "./model.js";
import ShopGroup from "./ShopGroup.jsx";

const live = { id: "live", slug: "live-shop", name: "Live Shop", whatsapp: "254700000001", phone: "254700000001", isOpen: true, lat: -1.28, lng: 36.82 };
const entryOf = (itemId, businessId, over = {}) => ({ itemId, businessId, businessSlug: businessId === "gone" ? "kevin-bakeries" : "live-shop", kind: "product", qty: 2, optionParam: "", optionLabel: "", snap: { name: `Saved ${itemId}`, unit: 1500, businessName: businessId === "gone" ? "Kevin bakeries" : "Live Shop" }, ...over });
const product = (id, over = {}) => ({ id, name: `Fresh ${id}`, businessId: "live", businessSlug: "live-shop", availability: "available", priceType: "fixed", regularPrice: 1500, pricing: { regularPrice: 1500, salePrice: 1500 }, business: live, ...over });
const data = (items, shops = { live }) => ({ items, shops, redirects: {}, now: 1, fetchedAt: 1 });

beforeEach(() => savedList().clear());

describe("a line that cannot be bought says which kind of cannot", () => {
  it("a shop that is not on EpicMKT: no chip on the line (the box explains), the last price, and a way to look for something like it", () => {
    const l = lineView(entryOf("a", "gone"), data({ a: null }, {}), { shopGone: true });
    expect(l).toMatchObject({ status: "unavailable", reason: "shop", chip: null, link: false });
    expect(l.was).toBe("KES 3,000");
  });

  it("an item gone from a live shop: a quiet 'No longer listed' chip, no link to a page that is not there", () => {
    const l = lineView(entryOf("a", "live"), data({ a: null }));
    expect(l).toMatchObject({ reason: "gone", link: false });
    expect(l.chip).toEqual({ tone: "muted", text: "No longer listed" });
  });

  it("an item that is only sold out: 'Sold out', and its page still opens because it may be back", () => {
    const l = lineView(entryOf("a", "live", { optionParam: "grey.128" }), data({ a: product("a", { availability: "out_of_stock" }) }));
    expect(l).toMatchObject({ reason: "soldout", link: true, name: "Fresh a" });
    expect(l.chip).toEqual({ tone: "warn", text: "Sold out" });
    expect(l.href).toBe("/b/live-shop/i/a?v=grey.128");
  });

  it("no last price when the saved copy had none", () => {
    const l = lineView(entryOf("a", "live", { snap: { name: "x" } }), data({ a: null }));
    expect(l.was).toBeNull();
  });
});

describe("the list order", () => {
  it("shops that are live come first, even when the shop that is gone was saved from most recently", () => {
    savedList().add(entryOf("p", "live", { savedAt: 1000 }));
    savedList().add(entryOf("q", "gone", { savedAt: 9000 }));
    const view = buildView(savedList().list(), data({ p: product("p"), q: null }));
    expect(view.groups.map((g) => g.name)).toEqual(["Live Shop", "Kevin bakeries"]);
    expect(view.groups[1].shopGone).toBe(true);
  });
});

const box = (name) => {
  savedList().clear();
  return name;
};
const showGroup = (entries, d) => {
  entries.forEach((e) => savedList().add(e));
  const group = buildView(savedList().list(), d).groups[0];
  return render(<MemoryRouter><ShopGroup group={group} loading={false} goTo={() => {}} /></MemoryRouter>);
};

describe("a shop that is not on EpicMKT right now", () => {
  beforeEach(() => box());

  it("says so once, in plain words, keeps the lines, and offers one clear way to clear them", async () => {
    const user = userEvent.setup();
    showGroup([entryOf("a", "gone")], data({ a: null }, {}));
    expect(screen.getByRole("heading", { name: "Kevin bakeries" })).toBeInTheDocument();
    expect(screen.getByText("Not on EpicMKT right now")).toBeInTheDocument();
    expect(screen.getByTestId("saved-shop-gone")).toHaveTextContent("Your saved items stay here in case it comes back.");
    expect(screen.getByTestId("saved-shop")).toHaveAttribute("data-gone", "true");
    await user.click(screen.getByRole("button", { name: "Remove from my list" }));
    expect(savedList().count()).toBe(0);
  });

  it("has no shop name link, no contact buttons, no subtotal and no empty footer bar", () => {
    showGroup([entryOf("a", "gone")], data({ a: null }, {}));
    expect(screen.queryByRole("link", { name: "Kevin bakeries" })).toBeNull();
    expect(screen.queryByTestId("saved-send")).toBeNull();
    expect(screen.queryByText(/Subtotal/i)).toBeNull();
    expect(document.querySelector("footer")).toBeNull();
  });

  it("shows each line with its last price and a 'Find similar' link to a search for it", () => {
    showGroup([entryOf("a", "gone")], data({ a: null }, {}));
    const line = screen.getByTestId("saved-line");
    expect(within(line).getByText("Last price KES 3,000")).toBeInTheDocument();
    expect(within(line).getByRole("link", { name: "Find similar" })).toHaveAttribute("href", "/products?q=Saved%20a");
    expect(within(line).queryByText("No longer available")).toBeNull();
  });
});

describe("a live shop with lines that cannot be bought", () => {
  beforeEach(() => box());

  it("is an ordinary box: the shop's own contact stays, and each line says what is wrong with it", () => {
    showGroup([entryOf("a", "live"), entryOf("b", "live")], data({ a: product("a", { availability: "out_of_stock" }), b: null }));
    expect(screen.queryByTestId("saved-shop-gone")).toBeNull();
    expect(screen.getByText("Sold out")).toBeInTheDocument();
    expect(screen.getByText("No longer listed")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Find similar" })).toHaveLength(2);
  });
});

