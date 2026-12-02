import { describe, it, expect, afterEach } from "vitest";
import { screen, within, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as api from "../../../api/index.js";
import { M, signedInApp } from "../../../test/utils.jsx";
import { configureAxe } from "vitest-axe";

const axe = configureAxe({ rules: { "color-contrast": { enabled: false } } });
const serious = async (node) => (await axe(node)).violations.filter((v) => ["serious", "critical"].includes(v.impact)).map((v) => v.id);

const realMatchMedia = window.matchMedia;
const media = (desktop) => {
  window.matchMedia = (q) => ({ matches: desktop && q.includes("min-width: 1024px"), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; } });
};

const open = async () => {
  media(true);
  const user = userEvent.setup();
  const view = await signedInApp("/business/catalog");
  await screen.findByTestId("listing-grid");
  await user.click(screen.getByRole("button", { name: "Prices" }));
  const table = await screen.findByTestId("price-table");
  return { user, view, table };
};
const rows = (table) => [...table.querySelectorAll("tbody tr[data-id]")];
const editable = (table) => rows(table).filter((r) => r.querySelector("[data-price]"));
const priceOf = (row) => row.querySelector("[data-price]").value;
const typePrice = async (user, row, text) => {
  const input = row.querySelector("[data-price]");
  await user.clear(input);
  await user.type(input, text);
};
const stored = (id) => M.state.items.find((i) => i.id === id);

afterEach(() => { document.body.innerHTML = ""; window.matchMedia = realMatchMedia; });

describe("catalogue price and stock table", () => {
  it("lists every item with a price box and an in stock switch", async () => {
    const { table } = await open();
    const all = rows(table);
    expect(all.length).toBeGreaterThan(5);
    const first = editable(table)[0];
    expect(within(first).getByRole("switch")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review changes" })).toBeDisabled();
  });

  it("edits several prices and stock flags, reviews them, saves once and can undo", async () => {
    const { user, table } = await open();
    const [a, b, c] = editable(table);
    const [idA, idB, idC] = [a, b, c].map((r) => r.dataset.id);
    const before = { a: stored(idA).price, b: stored(idB).price, stockC: stored(idC).availability };
    await typePrice(user, a, "1,234");
    await typePrice(user, b, "99.5");
    await user.click(within(c).getByRole("switch"));
    await user.click(screen.getByRole("button", { name: "Review 3 changes" }));
    const review = await screen.findByTestId("review-table");
    expect(within(review).getAllByRole("row")).toHaveLength(4);
    expect(review).toHaveTextContent("KES 1,234");
    expect(stored(idA).price).toBe(before.a);
    await user.click(screen.getByRole("button", { name: "Save 3 changes" }));
    const report = await screen.findByTestId("save-report");
    expect(report).toHaveTextContent("Saved: 3 items updated");
    expect(stored(idA).price).toBe(1234);
    expect(stored(idB).price).toBe(99.5);
    expect(stored(idC).availability).toBe("out_of_stock");
    await waitFor(() => expect(priceOf(rows(table).find((r) => r.dataset.id === idA))).toBe("1234"));
    await user.click(within(report).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getByTestId("save-report")).toHaveTextContent("Undone"));
    expect(stored(idA).price).toBe(before.a);
    expect(stored(idB).price).toBe(before.b);
    expect(stored(idC).availability).toBe(before.stockC);
    expect(within(screen.getByTestId("save-report")).queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("an invalid price blocks the review and says why", async () => {
    const { user, table } = await open();
    const [a] = editable(table);
    await typePrice(user, a, "12x");
    expect(screen.getByRole("button", { name: "Review changes" })).toBeDisabled();
    expect(screen.getByText(/1 price needs fixing/)).toBeInTheDocument();
    expect(within(a).getByLabelText(/^Price for/)).toHaveAttribute("aria-invalid", "true");
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.queryByText(/needs fixing/)).toBeNull();
  });

  it("a row the server refuses is named and the other rows still save", async () => {
    const { user, table } = await open();
    const [a, b] = editable(table);
    const priceB = stored(b.dataset.id).price;
    await typePrice(user, a, "777");
    await typePrice(user, b, "888");
    stored(b.dataset.id).priceType = "contact";
    await user.click(screen.getByRole("button", { name: "Review 2 changes" }));
    await user.click(screen.getByRole("button", { name: "Save 2 changes" }));
    const failures = await screen.findByTestId("save-failures");
    expect(failures).toHaveTextContent(stored(b.dataset.id).name);
    expect(failures).toHaveTextContent("no fixed price");
    expect(screen.getByTestId("save-report")).toHaveTextContent("Saved: 1 item updated");
    expect(stored(a.dataset.id).price).toBe(777);
    expect(stored(b.dataset.id).price).toBe(priceB);
    expect(priceOf(rows(table).find((r) => r.dataset.id === b.dataset.id))).toBe("888");
  });

  it("Enter moves to the next price box", async () => {
    const { user, table } = await open();
    const [a, b] = editable(table);
    await user.click(a.querySelector("[data-price]"));
    await user.keyboard("{Enter}");
    expect(document.activeElement).toBe(b.querySelector("[data-price]"));
  });

  it("items with quantity prices, options or a flash sale keep their price locked", async () => {
    const { table } = await open();
    const items = M.state.items;
    expect(items.length).toBeGreaterThan(0);
    const locked = rows(table).filter((r) => !r.querySelector("[data-price]"));
    for (const r of locked) expect(r.textContent).toMatch(/Quantity prices|Per option|In a flash sale|No fixed price/);
  });

  it("has no serious accessibility violations", async () => {
    const { table } = await open();
    expect(await serious(table)).toEqual([]);
  });

  it("handles 200 items: 40 prices and 10 stock flags save in one call, and one undo puts them all back", async () => {
    media(true);
    const user = userEvent.setup();
    await signedInApp("/business/catalog", () => {
      const base = M.state.items[0];
      M.setItems(Array.from({ length: 200 }, (_, n) => ({ ...base, id: `bulk-${n}`, name: `Item ${n}`, sort: n, price: 100 + n, priceType: "fixed", availability: "available", trackStock: false, visible: true, draft: false })));
    });
    await screen.findByTestId("listing-grid");
    await user.click(screen.getByRole("button", { name: "Prices" }));
    const table = await screen.findByTestId("price-table");
    const row = (n) => rows(table).find((r) => r.dataset.id === `bulk-${n}`);
    expect(rows(table)).toHaveLength(200);
    for (let n = 0; n < 40; n += 1) fireEvent.change(row(n * 5).querySelector("[data-price]"), { target: { value: String(5000 + n) } });
    for (let n = 1; n <= 10; n += 1) fireEvent.click(within(row(n * 5 + 2)).getByRole("switch"));
    await user.click(screen.getByRole("button", { name: /^Review \d+ changes$/ }));
    await user.click(screen.getByRole("button", { name: /^Save \d+ changes$/ }));
    expect(await screen.findByTestId("save-report")).toHaveTextContent("Saved: 50 items updated");
    expect(M.state.items.filter((i) => i.price >= 5000)).toHaveLength(40);
    expect(M.state.items.filter((i) => i.availability === "out_of_stock")).toHaveLength(10);
    await user.click(within(screen.getByTestId("save-report")).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getByTestId("save-report")).toHaveTextContent("Undone: 50 items put back"), { timeout: 8000 });
    expect(M.state.items.every((i, n) => i.price === 100 + n && i.availability === "available")).toBe(true);
  });
});
