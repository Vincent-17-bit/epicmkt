import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { variantForChoice } from "@epicmkt/shared";
import { phone } from "@epicmkt/shared/options/fixtures";

const getDetail = vi.hoisted(() => vi.fn());
vi.mock("../../api/index.js", () => ({ items: { getDetail } }));

import { savedList } from "../../lib/savedList.js";
import { useSaveAction } from "./useSave.js";
import { useItemSave } from "../item/useItemSave.js";

const fx = phone();
const detail = (variants = fx.optionVariants) => ({ ...fx.item, options: fx.options, optionVariants: variants, defaultVariantId: null });
const shop = { id: "b1", slug: "shop-one", name: "Shop One" };
const card = { id: "item-phone", name: "Samsung Galaxy S26", businessId: "b1", businessSlug: "shop-one", business: shop, hasOptions: true, pricing: { regularPrice: 22000, salePrice: 22000 } };

function Heart({ item }) {
  const action = useSaveAction(item);
  return <button type="button" onClick={action.onToggle}>{action.saved ? "saved" : "save"}</button>;
}

beforeEach(() => {
  savedList().clear();
  getDetail.mockReset();
});

describe("a card heart on an item with options", () => {
  it("saves the item's normal one when nothing was chosen, marked as worked out for the buyer, with that variant's price", async () => {
    getDetail.mockResolvedValue(detail());
    const user = userEvent.setup();
    render(<Heart item={card} />);
    await user.click(screen.getByRole("button", { name: "save" }));
    await waitFor(() => expect(savedList().count()).toBe(1));
    const line = savedList().list()[0];
    expect(line).toMatchObject({ itemId: "item-phone", optionParam: "grey.128", auto: true, qty: 1 });
    expect(line.optionLabel).toMatch(/grey/i);
    expect(line.snap.unit).toBe(21000);
    expect(getDetail).toHaveBeenCalledWith("item-phone");
    expect(await screen.findByRole("button", { name: "saved" })).toBeInTheDocument();
  });

  it("saves without an option, as before, when the item's details cannot be had", async () => {
    getDetail.mockRejectedValue(new Error("offline"));
    const user = userEvent.setup();
    render(<Heart item={card} />);
    await user.click(screen.getByRole("button", { name: "save" }));
    await waitFor(() => expect(savedList().count()).toBe(1));
    const line = savedList().list()[0];
    expect(line.optionParam).toBe("");
    expect(line).not.toHaveProperty("auto");
  });

  it("saves without an option when nothing is on sale to default to", async () => {
    getDetail.mockResolvedValue(detail(fx.optionVariants.map((v) => ({ ...v, status: "out_of_stock" }))));
    const user = userEvent.setup();
    render(<Heart item={card} />);
    await user.click(screen.getByRole("button", { name: "save" }));
    await waitFor(() => expect(savedList().count()).toBe(1));
    expect(savedList().list()[0].optionParam).toBe("");
  });

  it("does not ask for details for an item without options", async () => {
    const user = userEvent.setup();
    render(<Heart item={{ ...card, id: "item-plain", hasOptions: false }} />);
    await user.click(screen.getByRole("button", { name: "save" }));
    await waitFor(() => expect(savedList().count()).toBe(1));
    expect(getDetail).not.toHaveBeenCalled();
    expect(savedList().list()[0].optionParam).toBe("");
  });

  it("removes the item on the next tap", async () => {
    getDetail.mockResolvedValue(detail());
    const user = userEvent.setup();
    render(<Heart item={card} />);
    await user.click(screen.getByRole("button", { name: "save" }));
    await user.click(await screen.findByRole("button", { name: "saved" }));
    await waitFor(() => expect(savedList().count()).toBe(0));
  });
});

// The item page: `option` is what useOptionSelection returns. pickCount goes up only when the buyer picks a value.
const [a0, a1] = fx.options.map((a) => a.key);
const pickOf = (color, storage, pickCount) => {
  const choice = { [a0]: color, [a1]: storage };
  const variant = variantForChoice(fx.options, fx.optionVariants, choice);
  return { axes: fx.options, variants: fx.optionVariants, choice, variant, label: variant.label || `${color}, ${storage}`, unmatched: null, pickCount };
};
const ctxOf = (option, over = {}) => ({ item: { ...fx.item, id: "item-phone", name: "Samsung Galaxy S26", options: fx.options }, option, qty: 1, business: shop, preview: false, line: { unit: 25000 }, ...over });
const seed = (over) => savedList().add({ itemId: "item-phone", businessId: "b1", businessSlug: "shop-one", qty: 2, snap: { name: "Samsung Galaxy S26", unit: 21000 }, ...over });
const mountItem = (option, over) => renderHook((props) => useItemSave(ctxOf(props.option, over)), { initialProps: { option } });
const keys = () => savedList().list().map((e) => e.key);

describe("the item page and a line saved as the item's normal one", () => {
  it("follows the buyer's pick: the line moves to the new option, keeps its quantity, and takes the new label and price", () => {
    seed({ optionParam: "grey.128", optionLabel: "Grey, 128 GB", auto: true });
    const { rerender } = mountItem(pickOf("grey", "128", 0));
    expect(keys()).toEqual(["item-phone|grey.128"]);
    act(() => rerender({ option: pickOf("black", "256", 1) }));
    expect(keys()).toEqual(["item-phone|black.256"]);
    const line = savedList().list()[0];
    expect(line).toMatchObject({ qty: 2, auto: true, optionParam: "black.256" });
    expect(line.optionLabel).toMatch(/black/i);
    expect(line.snap.unit).toBe(25000);
    act(() => rerender({ option: pickOf("blue", "512", 2) }));
    expect(keys()).toEqual(["item-phone|blue.512"]);
  });

  it("does not move for anything but a pick: opening on another default or a shared link changes nothing in the list", () => {
    seed({ optionParam: "grey.128", optionLabel: "Grey, 128 GB", auto: true });
    const { rerender } = mountItem(pickOf("black", "256", 0));
    expect(keys()).toEqual(["item-phone|grey.128"]);
    act(() => rerender({ option: pickOf("blue", "512", 0) }));
    expect(keys()).toEqual(["item-phone|grey.128"]);
  });

  it("leaves a line the buyer chose themselves alone", () => {
    seed({ optionParam: "grey.128", optionLabel: "Grey, 128 GB" });
    const { rerender } = mountItem(pickOf("grey", "128", 0));
    act(() => rerender({ option: pickOf("black", "256", 1) }));
    expect(keys()).toEqual(["item-phone|grey.128"]);
  });

  it("does not touch the list when the picked combination already has its own line", () => {
    seed({ optionParam: "grey.128", optionLabel: "Grey, 128 GB", auto: true });
    seed({ optionParam: "black.256", optionLabel: "Black, 256 GB" });
    const { rerender } = mountItem(pickOf("grey", "128", 0));
    act(() => rerender({ option: pickOf("black", "256", 1) }));
    expect(keys().sort()).toEqual(["item-phone|black.256", "item-phone|grey.128"]);
  });

  it("does nothing in the seller's preview, or for an item that is not saved", () => {
    const { rerender } = mountItem(pickOf("grey", "128", 0), { preview: true });
    act(() => rerender({ option: pickOf("black", "256", 1) }));
    expect(keys()).toEqual([]);
  });

  it("tapping Save on another option converts the line the list picked into the buyer's own choice (no mark, not doubled)", () => {
    seed({ optionParam: "grey.128", optionLabel: "Grey, 128 GB", auto: true });
    const { result } = mountItem(pickOf("black", "256", 0));
    act(() => result.current.toggle());
    expect(keys()).toEqual(["item-phone|black.256"]);
    expect(savedList().list()[0]).not.toHaveProperty("auto");
    expect(savedList().list()[0].qty).toBe(1);
  });

  it("after the buyer confirmed it, a later pick no longer moves the line", () => {
    seed({ optionParam: "grey.128", optionLabel: "Grey, 128 GB", auto: true });
    const { result, rerender } = mountItem(pickOf("black", "256", 0));
    act(() => result.current.toggle());
    act(() => rerender({ option: pickOf("blue", "512", 1) }));
    expect(keys()).toEqual(["item-phone|black.256"]);
  });
});
