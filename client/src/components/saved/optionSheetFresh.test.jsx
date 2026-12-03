import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { phone } from "@epicmkt/shared/options/fixtures";

const getDetail = vi.hoisted(() => vi.fn());
vi.mock("../../api/index.js", () => ({ items: { getDetail } }));

import { savedList } from "../../lib/savedList.js";
import { lineView } from "./model.js";
import SavedLine from "./SavedLine.jsx";

const fx = phone();
const shop = { id: "b1", slug: "shop-one", name: "Shop One" };
const itemOf = (variants, axes = fx.options) => ({ ...fx.item, id: "item-phone", name: "Samsung Galaxy S26", businessId: "b1", businessSlug: "shop-one", availability: "available", options: axes, optionVariants: variants, defaultVariantId: null, business: shop });
const colourKey = fx.options[0].key;
// The product as the seller has it now: a colour taken off sale entirely (no value, no combination).
const withoutColour = (id) => ({
  options: fx.options.map((a, i) => (i === 0 ? { ...a, values: a.values.filter((v) => v.id !== id) } : a)),
  optionVariants: fx.optionVariants.filter((v) => v.choice[colourKey] !== id),
  defaultVariantId: null
});
const group = () => screen.getByRole("radiogroup", { name: new RegExp(`^${fx.options[0].label}:`) });
const colours = () => within(group()).getAllByRole("radio").map((r) => r.textContent.replace(/\s+/g, " ").trim().split(" ")[0]);

beforeEach(() => {
  savedList().clear();
  getDetail.mockReset();
});

async function openSheet(optionParam, optionLabel) {
  const user = userEvent.setup();
  savedList().add({ itemId: "item-phone", businessId: "b1", businessSlug: "shop-one", kind: "product", qty: 1, optionParam, optionLabel, snap: { name: "Samsung Galaxy S26", unit: 21000 } });
  const key = savedList().list()[0].key;
  const line = lineView(savedList().get(key), { items: { "item-phone": itemOf(fx.optionVariants) }, shops: { b1: shop }, redirects: {} });
  render(<MemoryRouter><ul><SavedLine line={line} loading={false} goTo={() => {}} /></ul></MemoryRouter>);
  await user.click(screen.getByRole("button", { name: /Change option/ }));
  await screen.findByRole("dialog");
  return user;
}

describe("the option sheet lists what the product offers now", () => {
  it("asks the product's details when it opens", async () => {
    getDetail.mockResolvedValue({ ...itemOf(fx.optionVariants) });
    await openSheet("grey.128", "Grey / 128 GB");
    expect(getDetail).toHaveBeenCalledWith("item-phone");
  });

  it("drops a colour the seller has taken off sale, as soon as the details arrive", async () => {
    getDetail.mockResolvedValue(withoutColour("black"));
    await openSheet("grey.128", "Grey / 128 GB");
    await waitFor(() => expect(colours().some((c) => /^black/i.test(c))).toBe(false));
    expect(colours().length).toBe(fx.options[0].values.length - 1);
  });

  it("keeps showing the saved copy when the details cannot be had", async () => {
    getDetail.mockRejectedValue(new Error("offline"));
    await openSheet("grey.128", "Grey / 128 GB");
    expect(colours().some((c) => /^black/i.test(c))).toBe(true);
  });

  it("moves the choice onto a colour that still exists when the one the line had is gone", async () => {
    getDetail.mockResolvedValue(withoutColour("grey"));
    await openSheet("grey.128", "Grey / 128 GB");
    await waitFor(() => expect(colours().some((c) => /^grey/i.test(c))).toBe(false));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Update" })).toBeEnabled();
  });
});
