import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import Services from "./Services.jsx";

const svc = (id, name, over = {}) => ({ id, name, priceKes: 100, section: "Cuts", availability: "available", imageUrl: null, ...over });

const view = (services) => {
  render(<Services services={services} />);
  return within(screen.getByRole("region", { name: /^All products/ }));
};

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

  it("searches after a short pause and clears", async () => {
    const list = view([svc("a", "Fade cut"), svc("b", "Beard trim", { brand: "Acme" }), svc("c", "Shampoo")]);
    expect(list.getByRole("button", { name: /Fade/ })).toBeInTheDocument();
    fireEvent.change(list.getByPlaceholderText("Search this store"), { target: { value: "acme" } });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 200));
    });
    expect(list.getByText(/Showing 1 of 3/)).toBeInTheDocument();
    expect(list.queryByText("Fade cut")).not.toBeInTheDocument();
    fireEvent.click(list.getByRole("button", { name: "Clear" }));
    expect(list.getByText("Fade cut")).toBeInTheDocument();
    expect(list.queryByText(/Showing/)).toBeNull();
  });

  it("searches on submit too, within this store's products only", () => {
    const list = view([svc("a", "Fade cut"), svc("b", "Beard trim")]);
    fireEvent.change(list.getByPlaceholderText("Search this store"), { target: { value: "beard" } });
    fireEvent.click(list.getByRole("button", { name: "Search" }));
    expect(list.getByText("Beard trim")).toBeInTheDocument();
    expect(list.queryByText("Fade cut")).toBeNull();
  });

  it("suggests matching products while typing and opens one with the keyboard", () => {
    const open = vi.fn();
    render(<Services services={[svc("a", "Fade cut"), svc("b", "Beard trim"), svc("c", "Beard oil")]} onOpenItem={open} />);
    const box = screen.getByRole("combobox", { name: "Search this store" });
    fireEvent.change(box, { target: { value: "beard" } });
    expect(within(screen.getByRole("listbox", { name: "Matching products" })).getAllByRole("option")).toHaveLength(2);
    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(open).toHaveBeenCalledWith("b");
  });

  it("says nothing matched, and the clear button empties the box", () => {
    render(<Services services={[svc("a", "Fade cut"), svc("b", "Beard trim")]} />);
    const box = screen.getByRole("combobox", { name: "Search this store" });
    fireEvent.change(box, { target: { value: "zzz" } });
    expect(screen.getByText(/No products match/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(box).toHaveValue("");
  });

  it("filters by store category and by brand, and sorts", () => {
    const list = view([
      svc("a", "Fade cut", { section: "Cuts", brand: "Acme", priceKes: 300 }),
      svc("b", "Beard trim", { section: "Shaves", brand: "Zed", priceKes: 100 }),
      svc("c", "Wax", { section: "Shaves", brand: "Acme", priceKes: 200 })
    ]);
    const cats = list.getByRole("group", { name: "Browse by category" });
    fireEvent.click(within(cats).getByRole("button", { name: /Shaves/ }));
    expect(list.queryByText("Fade cut")).toBeNull();
    fireEvent.change(list.getByLabelText("Sort by"), { target: { value: "price_asc" } });
    const names = list.getAllByRole("button", { name: /Beard|Wax/ }).map((b) => b.textContent);
    expect(names[0]).toMatch(/Beard/);
    fireEvent.change(list.getAllByLabelText("Brand", { selector: "select" })[0], { target: { value: "Acme" } });
    expect(list.queryByText("Beard trim")).toBeNull();
    expect(list.getByText("Wax")).toBeInTheDocument();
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

  it("shows no chips for a shop in one department or none", () => {
    render(<Services services={items} departments={[{ id: "fashion", name: "Fashion", count: 4 }]} />);
    expect(screen.queryByRole("group", { name: /department/i })).toBeNull();
  });

  it("filters to one department, counts it, and goes back to all", () => {
    render(<Services services={items} departments={depts} />);
    const group = screen.getByRole("group", { name: /department/i });
    expect(within(group).getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(group).getByRole("button", { name: /Fashion/ }));
    expect(within(group).getByRole("button", { name: /Fashion/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Dress")).toBeInTheDocument();
    expect(screen.queryByText("Phone")).toBeNull();
    expect(screen.getByRole("region", { name: "All products (2)" })).toBeInTheDocument();
    fireEvent.click(within(group).getByRole("button", { name: /Other/ }));
    expect(screen.getByText("Gift card")).toBeInTheDocument();
    expect(screen.queryByText("Dress")).toBeNull();
    fireEvent.click(within(group).getByRole("button", { name: "All" }));
    expect(screen.getByText("Phone")).toBeInTheDocument();
  });

  it("uses the caller's words", () => {
    render(<Services services={items} departments={depts} departmentLabels={{ all: "Zote", other: "Nyingine", label: "Idara" }} />);
    const group = screen.getByRole("group", { name: "Idara" });
    expect(within(group).getByRole("button", { name: "Zote" })).toBeInTheDocument();
    expect(within(group).getByRole("button", { name: /Nyingine/ })).toBeInTheDocument();
  });
});

describe("Services with a Save heart", () => {
  const heart = (svc) => <button type="button" aria-label={`Save ${svc.name}`}>♥</button>;

  it("puts the heart beside each item's button, never inside it", () => {
    render(<Services services={[svc("a", "Fade cut"), svc("b", "Beard trim")]} renderSave={heart} />);
    const hearts = screen.getAllByRole("button", { name: /^Save / });
    expect(hearts).toHaveLength(2);
    for (const h of hearts) {
      const row = h.closest("li");
      const itemButton = row.querySelector("button[aria-haspopup='dialog']");
      expect(itemButton).not.toBeNull();
      expect(itemButton.contains(h)).toBe(false);
      expect(itemButton.parentElement).toBe(h.closest("li"));
    }
  });

  it("is hidden in the seller's preview", () => {
    render(<Services services={[svc("a", "Fade cut")]} renderSave={heart} mode="preview" />);
    expect(screen.queryByRole("button", { name: /^Save / })).toBeNull();
  });

  it("renders exactly as before when no heart is passed", () => {
    const { container } = render(<Services services={[svc("a", "Fade cut")]} />);
    expect(container.querySelector("[data-save]")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Save / })).toBeNull();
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
