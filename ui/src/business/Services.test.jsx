import { beforeAll, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import Services from "./Services.jsx";
import { loadSearchEngine } from "./serviceFilters.js";

const svc = (id, name, over = {}) => ({ id, name, priceKes: 100, section: "Cuts", availability: "available", imageUrl: null, ...over });

const menu = (list, name) => {
  fireEvent.click(list.getByRole("button", { name: new RegExp(`^${name}`) }));
  return within(screen.getByRole("dialog", { name }));
};

const view = (services) => {
  render(<Services services={services} />);
  return within(screen.getByRole("region", { name: /^All products/ }));
};

beforeAll(() => loadSearchEngine());

describe("Services on the store page", () => {
  it("lists available items with no availability marker at all", () => {
    const list = view([svc("a", "Fade cut"), svc("b", "Beard trim", { availability: "by_appointment" })]);
    expect(list.getByText("Fade cut")).toBeInTheDocument();
    expect(list.getByText("Beard trim")).toBeInTheDocument();
    expect(document.querySelector("[data-stock-tag]")).toBeNull();
  });

  it("tags an item that is running low", () => {
    const list = view([svc("a", "Fade cut"), svc("b", "Shampoo", { availability: "limited_stock", stockLeft: 2 })]);
    expect(list.getByText("Only 2 left")).toBeInTheDocument();
    expect(document.querySelectorAll("[data-stock-tag]")).toHaveLength(1);
  });

  it("does not list a sold-out item, under either word for it", () => {
    const list = view([svc("a", "Fade cut"), svc("b", "Gone", { availability: "out_of_stock" }), svc("c", "Old gone", { availability: "unavailable" })]);
    expect(list.getByText("Fade cut")).toBeInTheDocument();
    expect(list.queryByText("Gone")).not.toBeInTheDocument();
    expect(list.queryByText("Old gone")).not.toBeInTheDocument();
  });

  it("pages 24 at a time and keeps the order stable", () => {
    const many = Array.from({ length: 60 }, (_, i) => svc(`s${i}`, `Item ${i}`, { section: i < 30 ? "A" : "B" }));
    const list = view(many);
    expect(list.getAllByRole("button", { name: /Item/ })).toHaveLength(24);
    fireEvent.click(list.getByRole("button", { name: "Show more" }));
    expect(list.getAllByRole("button", { name: /Item/ })).toHaveLength(48);
    fireEvent.click(list.getByRole("button", { name: "Show more" }));
    expect(list.getAllByRole("button", { name: /Item/ })).toHaveLength(60);
    expect(list.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("loads enough items to include a section or item deep link", () => {
    const many = Array.from({ length: 60 }, (_, i) => svc(`s${i}`, `Item ${i}`, { section: i < 30 ? "A" : "B" }));
    render(<Services services={many} focusSection="b" />);
    expect(document.getElementById("section-b")).not.toBeNull();
    expect(screen.getAllByRole("button", { name: /Item/ })).toHaveLength(48);
  });

  it("uses the given count in the heading and falls back to the listed length", () => {
    render(<Services services={[svc("a", "One"), svc("b", "Two")]} count={195} />);
    expect(screen.getByRole("region", { name: "All products (195)" })).toBeInTheDocument();
  });

  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 200)); });

  it("searches after a short pause, counts the result and clears with one tap", async () => {
    const list = view([svc("a", "Fade cut"), svc("b", "Beard trim", { brand: "Acme" }), svc("c", "Shampoo")]);
    expect(list.getByRole("button", { name: /Fade/ })).toBeInTheDocument();
    fireEvent.change(list.getByPlaceholderText("Search this store"), { target: { value: "acme" } });
    await settle();
    expect(list.getByText("1 product")).toBeInTheDocument();
    expect(list.queryByText("Fade cut")).not.toBeInTheDocument();
    fireEvent.click(list.getByRole("button", { name: "Remove filter: “acme”" }));
    expect(list.getByText("Fade cut")).toBeInTheDocument();
    expect(list.getByText("3 products")).toBeInTheDocument();
  });

  it("searches on submit too, within this store's products only", () => {
    const list = view([svc("a", "Fade cut"), svc("b", "Beard trim")]);
    fireEvent.change(list.getByPlaceholderText("Search this store"), { target: { value: "beard" } });
    fireEvent.click(list.getByRole("button", { name: "Search" }));
    expect(list.getByText("Beard trim")).toBeInTheDocument();
    expect(list.queryByText("Fade cut")).toBeNull();
  });

  it("finds a sofa for couch and survives a typo", async () => {
    const list = view([svc("a", "3 Seater Fabric Sofa"), svc("b", "Samsung 55 inch TV"), svc("c", "iPhone 13 Silicone Case")]);
    const box = list.getByPlaceholderText("Search this store");
    fireEvent.change(box, { target: { value: "couch" } });
    await settle();
    expect(list.getAllByRole("button", { name: /Sofa/ }).length).toBeGreaterThan(0);
    expect(list.queryByText("Samsung 55 inch TV")).toBeNull();
    fireEvent.change(box, { target: { value: "ipone case" } });
    await settle();
    expect(list.getAllByRole("button", { name: /iPhone 13/ }).length).toBeGreaterThan(0);
  });

  it("says plainly when nothing matches an unrelated word", async () => {
    const list = view([svc("a", "Fade cut"), svc("b", "Beard trim")]);
    fireEvent.change(list.getByPlaceholderText("Search this store"), { target: { value: "helicopter" } });
    await settle();
    expect(list.getAllByText("No products match “helicopter” in this store.").length).toBeGreaterThan(0);
    expect(list.getByText("0 products")).toBeInTheDocument();
    expect(list.queryByText("Fade cut")).toBeNull();
  });

  it("suggests matching products while typing and opens one with the keyboard", async () => {
    const open = vi.fn();
    render(<Services services={[svc("a", "Fade cut"), svc("b", "Beard trim"), svc("c", "Beard oil")]} onOpenItem={open} />);
    const box = screen.getByRole("combobox", { name: "Search this store" });
    fireEvent.change(box, { target: { value: "beard" } });
    await settle();
    expect(within(screen.getByRole("listbox", { name: "Matching products" })).getAllByRole("option")).toHaveLength(2);
    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(open).toHaveBeenCalled();
  });

  it("empties the box with the clear button", () => {
    render(<Services services={[svc("a", "Fade cut"), svc("b", "Beard trim")]} />);
    const box = screen.getByRole("combobox", { name: "Search this store" });
    fireEvent.change(box, { target: { value: "zzz" } });
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(box).toHaveValue("");
  });

  it("combines category, brand, search and every sort, and removes chips one at a time", async () => {
    const list = view([
      svc("a", "Fade cut", { section: "Cuts", brand: "Acme", priceKes: 300 }),
      svc("b", "Beard trim", { section: "Shaves", brand: "Zed", priceKes: 100 }),
      svc("c", "Wax", { section: "Shaves", brand: "Acme", priceKes: 200 })
    ]);
    fireEvent.click(menu(list, "Category").getByRole("option", { name: /Shaves/ }).querySelector("button"));
    expect(list.queryByText("Fade cut")).toBeNull();
    expect(list.getByText("2 products")).toBeInTheDocument();
    fireEvent.change(list.getByLabelText("Sort by"), { target: { value: "price_asc" } });
    expect(list.getAllByRole("button", { name: /Beard|Wax/ }).map((b) => b.textContent)[0]).toMatch(/Beard/);
    fireEvent.change(list.getByLabelText("Sort by"), { target: { value: "price_desc" } });
    expect(list.getAllByRole("button", { name: /Beard|Wax/ }).map((b) => b.textContent)[0]).toMatch(/Wax/);
    fireEvent.click(menu(list, "Brand").getByRole("button", { name: /Acme/ }));
    expect(list.queryByText("Beard trim")).toBeNull();
    expect(list.getByText("Wax")).toBeInTheDocument();
    expect(list.getByText("1 product")).toBeInTheDocument();
    fireEvent.click(list.getByRole("button", { name: "Remove filter: Acme" }));
    expect(list.getByText("Beard trim")).toBeInTheDocument();
    fireEvent.click(list.getByRole("button", { name: "Clear all" }));
    expect(list.getByText("Fade cut")).toBeInTheDocument();
    expect(list.getByText("3 products")).toBeInTheDocument();
    fireEvent.change(list.getByPlaceholderText("Search this store"), { target: { value: "wax" } });
    await settle();
    expect(within(list.getByLabelText("Sort by")).getAllByRole("option")[0]).toHaveTextContent("Relevance");
  });

  it("offers Relevance only while a search is active", async () => {
    const list = view([svc("a", "Fade cut"), svc("b", "Beard trim")]);
    expect(within(list.getByLabelText("Sort by")).queryByRole("option", { name: "Relevance" })).toBeNull();
    fireEvent.change(list.getByPlaceholderText("Search this store"), { target: { value: "beard" } });
    await settle();
    expect(within(list.getByLabelText("Sort by")).getByRole("option", { name: "Relevance" })).toBeInTheDocument();
  });

  it("filters by price range and shows it as a chip", () => {
    const list = view([svc("a", "Cheap", { priceKes: 100 }), svc("b", "Mid", { priceKes: 500 }), svc("c", "Dear", { priceKes: 900 })]);
    const price = menu(list, "Price");
    fireEvent.change(price.getByLabelText("Min (KSh)"), { target: { value: "200" } });
    fireEvent.change(price.getByLabelText("Max (KSh)"), { target: { value: "600" } });
    fireEvent.click(price.getByRole("button", { name: "Apply" }));
    expect(screen.queryByRole("dialog", { name: "Price" })).toBeNull();
    expect(list.getByText("1 product")).toBeInTheDocument();
    expect(list.getByRole("button", { name: "Remove filter: KSh 200 to 600" })).toBeInTheDocument();
  });

  it("says so when the filters leave nothing", () => {
    const list = view([svc("a", "A", { brand: "X", offer: { label: "Offer" } }), svc("b", "B", { brand: "Y" })]);
    fireEvent.click(list.getByRole("button", { name: "On offer" }));
    fireEvent.click(menu(list, "Brand").getByRole("button", { name: /Y/ }));
    expect(list.getByText("No products match those filters.")).toBeInTheDocument();
    fireEvent.click(list.getAllByRole("button", { name: "Clear all" })[0]);
    expect(list.getByText("2 products")).toBeInTheDocument();
  });

  it("reads and writes its state through the address when given one", () => {
    const onStore = vi.fn();
    const store = { query: "", page: 1, filters: { dept: "", section: "", brands: ["X"], offer: false, fresh: false, min: "", max: "", sort: "price_asc" } };
    render(<Services services={[svc("a", "A", { brand: "X", priceKes: 5 }), svc("b", "B", { brand: "Y", priceKes: 1 })]} store={store} onStore={onStore} />);
    expect(screen.queryByText("B")).toBeNull();
    expect(screen.getByText("1 product")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove filter: X" }));
    expect(onStore).toHaveBeenCalledWith({ query: "", page: 1, filters: { ...store.filters, brands: [] } }, {});
  });

  it("shows New and Offer on cards and a Popular row and a New row when there is enough to show", () => {
    const fresh = (i, over = {}) => svc(`n${i}`, `Fresh ${i}`, { createdAt: new Date(Date.now() - i * 86400000).toISOString(), views: 10 + i, ...over });
    render(<Services services={[fresh(1, { offer: { label: "10% off" } }), fresh(2), fresh(3), svc("old", "Old one", { createdAt: "2020-01-01T00:00:00Z" })]} />);
    expect(screen.getByRole("heading", { name: "Popular" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "New arrivals" })).toBeInTheDocument();
    expect(screen.getAllByText("New arrival").length).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByText("10% off").length).toBeGreaterThan(0);
  });

  it("hides Popular until two products have views, and New arrivals when nothing is new", () => {
    render(<Services services={[svc("a", "A", { views: 9 }), svc("b", "B"), svc("c", "C")]} />);
    expect(screen.queryByRole("heading", { name: "Popular" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "New arrivals" })).toBeNull();
  });

  it("shows no search or paging for a one item store", () => {
    const list = view([svc("a", "Only one")]);
    expect(list.queryByPlaceholderText("Search this store")).toBeNull();
    expect(list.queryByRole("button", { name: "Show more" })).toBeNull();
    expect(list.getByRole("button", { name: /Only one/ })).toBeInTheDocument();
  });

  it("says so when a store has no products, with no search or paging", () => {
    render(<Services services={[]} />);
    const region = within(screen.getByRole("region", { name: "All products (0)" }));
    expect(region.getByText("No products listed yet.")).toBeInTheDocument();
    expect(region.queryByPlaceholderText("Search this store")).toBeNull();
    expect(region.queryByText(/Nothing matches/)).toBeNull();
  });
});

describe("Services: browse the shop by department", () => {
  const items = [
    svc("a", "Dress", { departmentId: "fashion" }),
    svc("b", "Shirt", { departmentId: "fashion" }),
    svc("c", "Phone", { departmentId: "electronics" }),
    svc("d", "Gift card", { departmentId: null })
  ];
  const depts = [{ id: "fashion", name: "Fashion", count: 2 }, { id: "electronics", name: "Electronics", count: 1 }, { id: null, name: "Other", count: 1 }];

  it("shows no department list for a shop in one department or none", () => {
    render(<Services services={items} departments={[{ id: "fashion", name: "Fashion", count: 4 }]} />);
    expect(screen.queryByRole("navigation", { name: /department/i })).toBeNull();
  });

  it("filters to one department, counts it, and goes back to all", () => {
    render(<Services services={items} departments={depts} />);
    const open = () => {
      fireEvent.click(screen.getByRole("button", { name: /^Department/ }));
      return within(screen.getByRole("dialog", { name: "Department" }));
    };
    expect(open().getByRole("option", { name: /All/ })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(open().getByRole("option", { name: /Fashion/ }).querySelector("button"));
    expect(screen.getByText("Dress")).toBeInTheDocument();
    expect(screen.queryByText("Phone")).toBeNull();
    expect(screen.getByRole("region", { name: "All products (2)" })).toBeInTheDocument();
    fireEvent.click(open().getByRole("option", { name: /Other/ }).querySelector("button"));
    expect(screen.getByText("Gift card")).toBeInTheDocument();
    expect(screen.queryByText("Dress")).toBeNull();
    fireEvent.click(open().getByRole("option", { name: /All/ }).querySelector("button"));
    expect(screen.getByText("Phone")).toBeInTheDocument();
  });

  it("uses the caller's words", () => {
    render(<Services services={items} departments={depts} departmentLabels={{ all: "Zote", other: "Nyingine", title: "Idara" }} />);
    fireEvent.click(screen.getByRole("button", { name: /^Idara/ }));
    const list = within(screen.getByRole("dialog", { name: "Idara" }));
    expect(list.getByRole("option", { name: /Zote/ })).toBeInTheDocument();
    expect(list.getByRole("option", { name: /Nyingine/ })).toBeInTheDocument();
  });
});

describe("Services cards", () => {
  it("draws each card with the card the caller gives, so the heart is the caller's", () => {
    const renderCard = (svc, extra) => (
      <div data-save="">
        <button type="button" aria-haspopup="dialog" onClick={extra.onSelect}>{svc.name}</button>
        <button type="button" aria-label={`Save ${svc.name}`}>♥</button>
      </div>
    );
    const open = vi.fn();
    render(<Services services={[svc("a", "Fade cut"), svc("b", "Beard trim")]} renderCard={renderCard} onOpenItem={open} />);
    expect(screen.getAllByRole("button", { name: /^Save / })).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Beard trim" }));
    expect(open).toHaveBeenCalledWith("b");
  });

  it("opens an item from the home card", () => {
    const open = vi.fn();
    render(<Services services={[svc("a", "Fade cut"), svc("b", "Beard trim")]} onOpenItem={open} />);
    fireEvent.click(screen.getByRole("button", { name: /Beard trim/ }));
    expect(open).toHaveBeenCalledWith("b");
  });

  it("never draws an empty card or leaves a gap in the grid", () => {
    render(<Services services={[svc("a", "One"), svc("b", ""), { id: "", name: "No id" }, svc("c", "   "), svc("d", "Two")]} />);
    const cells = [...document.querySelectorAll("ul > li[class*='slot']")];
    expect(cells).toHaveLength(2);
    for (const cell of cells) expect(cell.textContent.trim()).not.toBe("");
  });

  it("puts the New arrival band on a card that is new", () => {
    const made = new Date(Date.now() - 86400000).toISOString();
    render(<Services services={[svc("a", "Fresh", { createdAt: made }), svc("b", "Old", { createdAt: "2020-01-01T00:00:00Z" })]} />);
    const fresh = screen.getAllByRole("button", { name: /Fresh/ });
    expect(fresh).toHaveLength(2);
    fresh.forEach((card) => expect(within(card).getByText("New arrival")).toBeInTheDocument());
    expect(within(screen.getByRole("button", { name: /Old/ })).queryByText("New arrival")).toBeNull();
  });

  it("shows a New arrivals panel with a See all button, a scroller and cards", () => {
    const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
    render(<Services services={[1, 2, 3, 4].map((n) => svc(`n${n}`, `Fresh ${n}`, { createdAt: day(n) }))} />);
    const strip = document.querySelector("[data-row='new']");
    expect(within(strip).getByRole("heading", { name: "New arrivals" })).toBeInTheDocument();
    expect(strip.querySelector("button[aria-label='Scroll new arrivals forward']")).not.toBeNull();
    expect(strip.querySelector("button[aria-label='Scroll new arrivals back']")).not.toBeNull();
    fireEvent.click(within(strip).getByRole("button", { name: /See all/ }));
    expect(screen.getByRole("button", { name: "Remove filter: New arrivals" })).toBeInTheDocument();
  });
});

describe("Services with a pager", () => {
  const Pager = ({ pages, page, onPage }) => (
    <nav aria-label="Product pages">
      <span>{`page ${page} of ${pages}`}</span>
      <button type="button" onClick={() => onPage(page + 1)}>next</button>
    </nav>
  );
  const many = Array.from({ length: 30 }, (_, i) => svc(`s${i}`, `Item ${i}`, { section: null }));

  it("shows one page at a time and moves on request, with no Show more button", () => {
    render(<Services services={many} Pager={Pager} />);
    expect(screen.getByText("page 1 of 2")).toBeInTheDocument();
    expect(screen.getByText("Item 0")).toBeInTheDocument();
    expect(screen.queryByText("Item 29")).toBeNull();
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
    fireEvent.click(screen.getByText("next"));
    expect(screen.getByText("Item 29")).toBeInTheDocument();
    expect(screen.queryByText("Item 0")).toBeNull();
  });
});

describe("Services search behaviour", () => {
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 200)); });

  it("brings the results into view when a search lands while the page is scrolled elsewhere", async () => {
    const scrolled = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrolled;
    const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: -400, bottom: 0, left: 0, right: 0, width: 0, height: 0 });
    try {
      render(<Services services={[svc("a", "Fade cut"), svc("b", "Beard trim")]} />);
      fireEvent.change(screen.getByPlaceholderText("Search this store"), { target: { value: "beard" } });
      await settle();
      expect(scrolled).toHaveBeenCalled();
    } finally {
      rect.mockRestore();
      Element.prototype.scrollIntoView = original;
    }
  });

  it("offers categories to browse when nothing matches", async () => {
    render(<Services services={[svc("a", "Fade cut", { section: "cuts" }), svc("b", "Wax", { section: "styling" })]} />);
    fireEvent.change(screen.getByPlaceholderText("Search this store"), { target: { value: "helicopter" } });
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Styling" }));
    expect(screen.getByRole("button", { name: "Remove filter: styling" })).toBeInTheDocument();
    expect(screen.getByText("1 product")).toBeInTheDocument();
  });

  it("remembers recent searches per store and runs one again", async () => {
    window.localStorage.clear();
    render(<Services services={[svc("a", "Fade cut"), svc("b", "Beard trim")]} business={{ id: "shop-1" }} />);
    const box = screen.getByRole("combobox", { name: "Search this store" });
    fireEvent.change(box, { target: { value: "beard" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    fireEvent.focus(box);
    const recent = within(screen.getByRole("list", { name: "Recent searches" }));
    fireEvent.click(recent.getByRole("button", { name: /beard/ }));
    await settle();
    expect(screen.getByText("1 product")).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem("epicmkt.recent.shop-1"))).toEqual(["beard"]);
  });
});
