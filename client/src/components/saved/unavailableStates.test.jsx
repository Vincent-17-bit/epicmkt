import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { savedList } from "../../lib/savedList.js";
import { buildView, lineView } from "./model.js";
import ShopGroup from "./ShopGroup.jsx";
import UnavailableSection from "./UnavailableSection.jsx";

const live = { id: "live", slug: "live-shop", name: "Live Shop", whatsapp: "254700000001", phone: "254700000001", isOpen: true, lat: -1.28, lng: 36.82 };
const entryOf = (itemId, businessId, over = {}) => ({ itemId, businessId, businessSlug: businessId === "gone" ? "kevin-bakeries" : "live-shop", kind: "product", qty: 2, optionParam: "", optionLabel: "", snap: { name: `Saved ${itemId}`, unit: 1500, businessName: businessId === "gone" ? "Kevin bakeries" : "Live Shop" }, ...over });
const product = (id, over = {}) => ({ id, name: `Fresh ${id}`, businessId: "live", businessSlug: "live-shop", availability: "available", priceType: "fixed", regularPrice: 1500, pricing: { regularPrice: 1500, salePrice: 1500 }, business: live, ...over });
const data = (items, shops = { live }) => ({ items, shops, redirects: {}, now: 1, fetchedAt: 1 });

beforeEach(() => savedList().clear());

describe("a line that cannot be bought says which kind of cannot", () => {
  it("a shop that is not on EpicMKT: no chip, the last price, no link to a page that is not there", () => {
    const l = lineView(entryOf("a", "gone"), data({ a: null }, {}), { shopGone: true });
    expect(l).toMatchObject({ status: "unavailable", reason: "shop", chip: null, link: false });
    expect(l.was).toBe("KES 3,000");
  });

  it("an item gone from a live shop: no chip and no link", () => {
    const l = lineView(entryOf("a", "live"), data({ a: null }));
    expect(l).toMatchObject({ reason: "gone", link: false, chip: null });
  });

  it("an item that is only sold out: 'Sold out', and its page still opens because it may be back", () => {
    const l = lineView(entryOf("a", "live", { optionParam: "grey.128" }), data({ a: product("a", { availability: "out_of_stock" }) }));
    expect(l).toMatchObject({ reason: "soldout", link: true, name: "Fresh a" });
    expect(l.chip).toEqual({ tone: "warn", text: "Sold out" });
    expect(l.href).toBe("/b/live-shop/i/a?v=grey.128");
  });

  it("no last price when the saved copy had none", () => {
    expect(lineView(entryOf("a", "live", { snap: { name: "x" } }), data({ a: null })).was).toBeNull();
  });
});

describe("the list is split into what can be ordered and what cannot", () => {
  it("shops with something to order come first, even when the shop that is gone was saved from most recently", () => {
    savedList().add(entryOf("p", "live", { savedAt: 1000 }));
    savedList().add(entryOf("q", "gone", { savedAt: 9000 }));
    const view = buildView(savedList().list(), data({ p: product("p"), q: null }));
    expect(view.live.map((g) => g.name)).toEqual(["Live Shop"]);
    expect(view.liveCount).toBe(1);
    expect(view.unavailable.map((l) => [l.name, l.shopName])).toEqual([["Saved q", "Kevin bakeries"]]);
    expect(view.count).toBe(2);
  });

  it("a live shop's box holds only what can be ordered; its dead lines go to the section, still named for their shop", () => {
    savedList().add(entryOf("a", "live"));
    savedList().add(entryOf("b", "live"));
    savedList().add(entryOf("c", "live"));
    const view = buildView(savedList().list(), data({ a: product("a", { availability: "out_of_stock" }), b: null, c: product("c") }));
    const [group] = view.live;
    expect(group.buyable.map((l) => l.itemId)).toEqual(["c"]);
    expect(group.lines).toHaveLength(3);
    expect(view.unavailable.map((l) => l.shopName)).toEqual(["Live Shop", "Live Shop"]);
    expect(group.subtotal).toBe(3000);
  });

  it("a shop with nothing left to order has no box at all", () => {
    savedList().add(entryOf("q", "gone"));
    expect(buildView(savedList().list(), data({ q: null }, {})).live).toEqual([]);
  });
});

const rows = () => [
  { ...lineView(entryOf("a", "gone"), data({ a: null }, {}), { shopGone: true }), shopName: "Kevin bakeries" },
  { ...lineView(entryOf("b", "live", { optionParam: "grey.128" }), data({ b: product("b", { availability: "out_of_stock" }) })), shopName: "Live Shop" }
];
const showSection = (props) => render(<MemoryRouter><UnavailableSection lines={rows()} goTo={() => {}} {...props} /></MemoryRouter>);

describe("the Unavailable section", () => {
  it("is one collapsed line with a count, no sentences", () => {
    showSection();
    const section = screen.getByTestId("saved-unavailable");
    expect(within(section).getByRole("button", { name: /^Unavailable/ })).toHaveAttribute("aria-expanded", "false");
    expect(section).toHaveTextContent("2");
    expect(screen.queryByTestId("saved-line")).toBeNull();
    expect(section.textContent.length).toBeLessThan(40);
  });

  it("opens to rows with the picture, the name, the shop, and the price it had, struck through", async () => {
    showSection();
    await userEvent.click(screen.getByRole("button", { name: /^Unavailable/ }));
    const [gone, soldOut] = screen.getAllByTestId("saved-line");
    expect(within(gone).getByText("Saved a")).toBeInTheDocument();
    expect(within(gone).getByText("Kevin bakeries")).toBeInTheDocument();
    expect(within(gone).getByText("KES 3,000").tagName).toBe("S");
    expect(within(gone).queryByRole("link", { name: "Saved a" })).toBeNull();
    expect(within(soldOut).getByText("Sold out")).toBeInTheDocument();
    expect(within(soldOut).getByRole("link", { name: "Fresh b" })).toHaveAttribute("href", "/b/live-shop/i/b?v=grey.128");
  });

  it("starts open when it is all there is, follows that as the data arrives, and stays where the buyer put it", async () => {
    const { rerender } = showSection({ startOpen: false });
    expect(screen.queryByTestId("saved-line")).toBeNull();
    rerender(<MemoryRouter><UnavailableSection lines={rows()} startOpen goTo={() => {}} /></MemoryRouter>);
    expect(screen.getAllByTestId("saved-line")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: /^Unavailable/ }));
    rerender(<MemoryRouter><UnavailableSection lines={rows()} startOpen={false} goTo={() => {}} /></MemoryRouter>);
    expect(screen.queryByTestId("saved-line")).toBeNull();
  });

  it("each row has two icon buttons: look for something like it, and remove; removing one leaves the others", async () => {
    const user = userEvent.setup();
    savedList().add(entryOf("a", "gone"));
    savedList().add(entryOf("b", "live"));
    const [a, b] = ["a", "b"].map((id) => savedList().list().find((e) => e.itemId === id));
    render(<MemoryRouter><UnavailableSection startOpen goTo={() => {}} lines={[{ ...rows()[0], key: a.key }, { ...rows()[1], key: b.key }]} /></MemoryRouter>);
    expect(screen.getAllByRole("link", { name: "Find similar" })[0]).toHaveAttribute("href", "/products?q=Saved%20a");
    await user.click(screen.getByRole("button", { name: "Remove Saved a" }));
    expect(savedList().list().map((e) => e.itemId)).toEqual(["b"]);
  });

  it("the trash in the header removes everything unavailable and nothing else", async () => {
    const user = userEvent.setup();
    savedList().add(entryOf("a", "gone"));
    savedList().add(entryOf("b", "live"));
    savedList().add(entryOf("keep", "live"));
    const [a, b] = ["a", "b"].map((id) => savedList().list().find((e) => e.itemId === id));
    render(<MemoryRouter><UnavailableSection goTo={() => {}} lines={[{ ...rows()[0], key: a.key }, { ...rows()[1], key: b.key }]} /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: "Remove unavailable items" }));
    expect(savedList().list().map((e) => e.itemId)).toEqual(["keep"]);
  });

  it("renders nothing when there is nothing unavailable", () => {
    const { container } = render(<MemoryRouter><UnavailableSection lines={[]} goTo={() => {}} /></MemoryRouter>);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("a shop box", () => {
  it("shows only what can be ordered, no item count and no sentence about hours", () => {
    savedList().add(entryOf("a", "live"));
    savedList().add(entryOf("b", "live"));
    const group = buildView(savedList().list(), data({ a: product("a"), b: null })).live[0];
    render(<MemoryRouter><ShopGroup group={group} loading={false} goTo={() => {}} /></MemoryRouter>);
    expect(screen.getAllByTestId("saved-line")).toHaveLength(1);
    expect(screen.getByText("Open")).toBeInTheDocument();
    expect(screen.queryByText(/items?$/)).toBeNull();
    expect(screen.getByTestId("saved-send")).toBeInTheDocument();
  });

  it("says just Closed for a closed shop, with the shop's own hours as the tooltip", () => {
    savedList().add(entryOf("a", "live"));
    const closed = { ...live, isOpen: false, statusLine: "Reopens tomorrow at 8:00 AM" };
    const group = buildView(savedList().list(), data({ a: product("a", { business: closed }) }, { live: closed })).live[0];
    render(<MemoryRouter><ShopGroup group={group} loading={false} goTo={() => {}} /></MemoryRouter>);
    const status = screen.getByText("Closed");
    expect(status).toHaveAttribute("title", "Reopens tomorrow at 8:00 AM");
    expect(screen.queryByText(/Reopens/)).toBeNull();
  });
});
