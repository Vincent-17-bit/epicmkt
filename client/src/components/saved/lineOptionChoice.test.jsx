import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { choiceToParam } from "@epicmkt/shared";
import { phone, sofa } from "@epicmkt/shared/options/fixtures";
import { lineView } from "./model.js";
import { useLineOptionChoice } from "./useLineOptionChoice.js";

const itemOf = (fx, extra = {}) => ({ ...fx.item, id: "i1", options: fx.options, optionVariants: fx.optionVariants, defaultVariantId: fx.defaultVariantId ?? null, ...extra });
const paramOf = (o) => choiceToParam(o.axes, o.choice);

describe("useLineOptionChoice", () => {
  it("starts on the line's option", () => {
    const { result } = renderHook(() => useLineOptionChoice(itemOf(phone()), "black.256"));
    expect(paramOf(result.current)).toBe("black.256");
    expect(result.current.pickCount).toBe(0);
  });

  it("starts on the seller's default when the line has no option, and on the cheapest in stock when there is none", () => {
    expect(paramOf(renderHook(() => useLineOptionChoice(itemOf(sofa()), "")).result.current)).toBe("velvet.2-seater");
    expect(paramOf(renderHook(() => useLineOptionChoice(itemOf(phone()), "")).result.current)).toBe("grey.128");
  });

  it("starts on a combination that exists when the line's option is gone, never on the missing one", () => {
    const { result } = renderHook(() => useLineOptionChoice(itemOf(phone()), "zzz.1"));
    expect(result.current.variant).toBeTruthy();
  });

  it("picking a value changes the choice, counts the pick, keeps the other option types where they fit, and touches no link", () => {
    const { result } = renderHook(() => useLineOptionChoice(itemOf(phone()), "grey.128"));
    const storage = result.current.axes[1].key;
    act(() => result.current.select(storage, "256"));
    expect(paramOf(result.current)).toBe("grey.256");
    expect(result.current.pickCount).toBe(1);
    expect(result.current.lastAxisKey).toBe(storage);
    expect(window.location.search).toBe("");
  });

  it("choose() jumps to a whole combination", () => {
    const { result } = renderHook(() => useLineOptionChoice(itemOf(phone()), "grey.128"));
    const [colour, storage] = result.current.axes.map((a) => a.key);
    act(() => result.current.choose({ [colour]: "black", [storage]: "256" }));
    expect(paramOf(result.current)).toBe("black.256");
  });

  it("is null for an item with no options or no item", () => {
    expect(renderHook(() => useLineOptionChoice({ id: "x" }, "")).result.current).toBeNull();
    expect(renderHook(() => useLineOptionChoice(null, "")).result.current).toBeNull();
  });
});

describe("which lines can open the option sheet (line.picker)", () => {
  const fx = phone();
  const item = { ...itemOf(fx), id: "i1", name: "Galaxy", businessId: "b1", businessSlug: "s", availability: "available", business: { id: "b1", slug: "s", name: "S" } };
  const entry = { key: "i1|grey.128", itemId: "i1", businessId: "b1", businessSlug: "s", optionParam: "grey.128", optionLabel: "Grey / 128 GB", qty: 1, kind: "product", snap: { name: "Galaxy", unit: 21000 } };
  const data = (items, redirects = {}) => ({ items, shops: { b1: { id: "b1", slug: "s", name: "S" } }, redirects });

  it("is the item for a line whose item has options", () => {
    expect(lineView(entry, data({ i1: item })).picker).toBe(item);
  });
  it("is null before today's data has loaded (only the saved copy to go on), for an item without options, and for an item that is gone", () => {
    expect(lineView(entry, null).picker).toBeNull();
    const plain = { ...item, options: [], optionVariants: [] };
    expect(lineView({ ...entry, optionParam: "", optionLabel: "" }, data({ i1: plain })).picker).toBeNull();
    expect(lineView(entry, data({ i1: null })).picker).toBeNull();
  });
  it("is null for a line that follows a merge into another item", () => {
    const merged = lineView(entry, data({ i2: { ...item, id: "i2" }, i1: null }, { i1: { itemId: "i2", param: "grey.128" } }));
    expect(merged.redirected).toBe(true);
    expect(merged.picker).toBeNull();
  });
});
