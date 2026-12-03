import { beforeEach, describe, expect, it } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { phone } from "@epicmkt/shared/options/fixtures";
import { savedList } from "../../lib/savedList.js";
import { useToastStore } from "../../stores/toast.js";
import { lineView } from "./model.js";
import SavedLine from "./SavedLine.jsx";

const fx = phone();
const shop = { id: "b1", slug: "shop-one", name: "Shop One" };
const itemOf = (variants = fx.optionVariants, extra = {}) => ({
  ...fx.item, id: "item-phone", name: "Samsung Galaxy S26", businessId: "b1", businessSlug: "shop-one", availability: "available",
  options: fx.options, optionVariants: variants, defaultVariantId: null, business: shop, ...extra
});
const base = { itemId: "item-phone", businessId: "b1", businessSlug: "shop-one", kind: "product", qty: 2, snap: { name: "Samsung Galaxy S26", unit: 21000 } };
const seed = (over) => savedList().add({ ...base, ...over });
const lineFor = (key, item = itemOf()) => lineView(savedList().get(key), { items: { "item-phone": item }, shops: { b1: shop }, redirects: {} });
const mount = (key, item) => render(<MemoryRouter><ul><SavedLine line={lineFor(key, item)} loading={false} goTo={() => {}} /></ul></MemoryRouter>);
const group = (name) => screen.getByRole("radiogroup", { name: new RegExp(`^${name}:`) });
const keys = () => savedList().list().map((e) => e.key).sort();
const toast = () => useToastStore.getState().toasts.at(-1);

beforeEach(() => {
  savedList().clear();
  useToastStore.setState({ toasts: [] });
});

describe("the option chip on a saved line", () => {
  it("shows the option as a button with a caret when the item has options to choose from", () => {
    seed({ optionParam: "grey.128", optionLabel: "Grey / 128 GB" });
    mount("item-phone|grey.128");
    expect(screen.getByRole("button", { name: /Change option for Samsung Galaxy S26: Grey \/ 128 GB/ })).toBeInTheDocument();
  });

  it("shows plain text, no button, for an item with no options", () => {
    savedList().add({ ...base, itemId: "plain", snap: { name: "Plain", unit: 500 }, optionLabel: "" });
    const line = lineView(savedList().get("plain|"), { items: { plain: { id: "plain", name: "Plain", businessId: "b1", businessSlug: "shop-one", availability: "available", regularPrice: 500, priceType: "fixed", pricing: { regularPrice: 500, salePrice: 500 }, business: shop } }, shops: { b1: shop }, redirects: {} });
    expect(line.picker).toBeNull();
  });

  it("is a 'Choose options' button on a line with no option, and a 'Choose another' button when the option is gone", () => {
    seed({ optionParam: "", optionLabel: "" });
    seed({ optionParam: "zzz.1", optionLabel: "Old option" });
    const { unmount } = mount("item-phone|");
    expect(screen.getByRole("button", { name: /Change option for Samsung Galaxy S26/ })).toBeInTheDocument();
    unmount();
    mount("item-phone|zzz.1");
    expect(screen.getByRole("button", { name: "Choose another" })).toBeInTheDocument();
  });
});

describe("changing the option from the list", () => {
  it("opens on the line's option with the price for the quantity in the list, and changes nothing until Update", async () => {
    const user = userEvent.setup();
    seed({ optionParam: "grey.128", optionLabel: "Grey / 128 GB" });
    mount("item-phone|grey.128");
    await user.click(screen.getByRole("button", { name: /Change option/ }));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByTestId("option-sheet-price")).toHaveTextContent("KES 42,000");
    expect(within(sheet).getByTestId("option-sheet-price")).toHaveTextContent("for 2");
    expect(within(sheet).getByTestId("option-sheet-label")).toHaveTextContent("Grey / 128 GB");
    expect(within(sheet).getByRole("button", { name: "Update" })).toBeDisabled();

    await user.click(within(group("Storage")).getByRole("radio", { name: /256 GB/ }));
    expect(within(sheet).getByTestId("option-sheet-label")).toHaveTextContent("256 GB");
    expect(within(sheet).getByTestId("option-sheet-price")).not.toHaveTextContent("KES 42,000");
    expect(keys()).toEqual(["item-phone|grey.128"]);
    expect(within(sheet).getByRole("button", { name: "Update" })).toBeEnabled();
  });

  it("Update moves the line to the new option, keeps its quantity, takes the new price, and drops the 'worked out for you' mark", async () => {
    const user = userEvent.setup();
    seed({ optionParam: "grey.128", optionLabel: "Grey / 128 GB", auto: true });
    mount("item-phone|grey.128");
    await user.click(screen.getByRole("button", { name: /Change option/ }));
    const sheet = await screen.findByRole("dialog");
    await user.click(within(group("Storage")).getByRole("radio", { name: /256 GB/ }));
    await user.click(within(sheet).getByRole("button", { name: "Update" }));
    expect(keys()).toEqual(["item-phone|grey.256"]);
    const line = savedList().list()[0];
    expect(line.qty).toBe(2);
    expect(line).not.toHaveProperty("auto");
    expect(line.optionLabel).toMatch(/256 GB/);
    expect(line.snap.unit).toBeGreaterThan(21000);
    expect(toast().message).toMatch(/^Changed to /);
  });

  it("Undo in the toast puts the line back as it was, including the mark", async () => {
    const user = userEvent.setup();
    seed({ optionParam: "grey.128", optionLabel: "Grey / 128 GB", auto: true });
    mount("item-phone|grey.128");
    await user.click(screen.getByRole("button", { name: /Change option/ }));
    const sheet = await screen.findByRole("dialog");
    await user.click(within(group("Storage")).getByRole("radio", { name: /256 GB/ }));
    await user.click(within(sheet).getByRole("button", { name: "Update" }));
    act(() => toast().action.onClick());
    expect(keys()).toEqual(["item-phone|grey.128"]);
    expect(savedList().list()[0]).toMatchObject({ qty: 2, optionLabel: "Grey / 128 GB", auto: true, snap: { unit: 21000 } });
  });

  it("when that option is already its own line, that line stays and this one goes; Undo brings this one back", async () => {
    const user = userEvent.setup();
    seed({ optionParam: "grey.256", optionLabel: "Grey / 256 GB", qty: 1 });
    seed({ optionParam: "grey.128", optionLabel: "Grey / 128 GB" });
    mount("item-phone|grey.128");
    await user.click(screen.getByRole("button", { name: /Change option/ }));
    const sheet = await screen.findByRole("dialog");
    await user.click(within(group("Storage")).getByRole("radio", { name: /256 GB/ }));
    await user.click(within(sheet).getByRole("button", { name: "Update" }));
    expect(keys()).toEqual(["item-phone|grey.256"]);
    expect(savedList().get("item-phone|grey.256").qty).toBe(1);
    expect(toast().message).toMatch(/already in your list/);
    act(() => toast().action.onClick());
    expect(keys()).toEqual(["item-phone|grey.128", "item-phone|grey.256"]);
    expect(savedList().get("item-phone|grey.128").qty).toBe(2);
  });

  it("choosing options for a line that has none saves the choice on that line", async () => {
    const user = userEvent.setup();
    seed({ optionParam: "", optionLabel: "" });
    mount("item-phone|");
    await user.click(screen.getByRole("button", { name: /Change option/ }));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByRole("button", { name: "Update" })).toBeEnabled();
    await user.click(within(group("Storage")).getByRole("radio", { name: /256 GB/ }));
    await user.click(within(sheet).getByRole("button", { name: "Update" }));
    expect(keys()).toEqual(["item-phone|grey.256"]);
    expect(savedList().list()[0].qty).toBe(2);
  });

  it("'Choose another' on a line whose option is gone opens the sheet instead of leaving the list", async () => {
    const user = userEvent.setup();
    seed({ optionParam: "zzz.1", optionLabel: "Old option" });
    mount("item-phone|zzz.1");
    await user.click(screen.getByRole("button", { name: "Choose another" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("Cancel and the close button leave the list exactly as it was", async () => {
    const user = userEvent.setup();
    seed({ optionParam: "grey.128", optionLabel: "Grey / 128 GB" });
    mount("item-phone|grey.128");
    await user.click(screen.getByRole("button", { name: /Change option/ }));
    let sheet = await screen.findByRole("dialog");
    await user.click(within(group("Storage")).getByRole("radio", { name: /256 GB/ }));
    await user.click(within(sheet).getByRole("button", { name: "Cancel" }));
    expect(keys()).toEqual(["item-phone|grey.128"]);
    await user.click(screen.getByRole("button", { name: /Change option/ }));
    sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByTestId("option-sheet-label")).toHaveTextContent("Grey / 128 GB");
    await user.click(within(sheet).getByRole("button", { name: "Close" }));
    expect(keys()).toEqual(["item-phone|grey.128"]);
  });

  it("a value nothing is on sale for is marked unavailable, and the sheet never saves a combination that is not on sale", async () => {
    const user = userEvent.setup();
    const soldOut = fx.optionVariants.map((v) => (v.choice.storage === "512" ? { ...v, status: "out_of_stock" } : v));
    seed({ optionParam: "grey.128", optionLabel: "Grey / 128 GB" });
    mount("item-phone|grey.128", itemOf(soldOut));
    await user.click(screen.getByRole("button", { name: /Change option/ }));
    const sheet = await screen.findByRole("dialog");
    const radio = within(group("Storage")).getByRole("radio", { name: /512 GB/ });
    expect(radio).toHaveAttribute("data-unavailable");
    await user.click(radio);
    // The sheet either shows a price and lets the buyer Update, or says it is not available and does not: never both, never a sold-out save.
    const shown = within(sheet).getByTestId("option-sheet-price").textContent;
    const update = within(sheet).getByRole("button", { name: "Update" });
    expect(update.disabled).toBe(!/^KES /.test(shown));
    if (!update.disabled) await user.click(update);
    const [only] = savedList().list();
    const saved = soldOut.find((v) => Object.values(v.choice).join(".") === only.optionParam);
    expect(saved?.status ?? "in_stock").not.toBe("out_of_stock");
  });
});

describe("the option sheet inside the Saved drawer", () => {
  it("does not touch the page's scroll lock: the drawer holds the page still, and closing the sheet must not let it move", async () => {
    const user = userEvent.setup();
    document.body.style.overflow = "hidden";
    seed({ optionParam: "grey.128", optionLabel: "Grey / 128 GB" });
    mount("item-phone|grey.128");
    expect(document.body.style.overflow).toBe("hidden");
    await user.click(screen.getByRole("button", { name: /Change option/ }));
    const sheet = await screen.findByRole("dialog");
    expect(document.body.style.overflow).toBe("hidden");
    await user.click(within(sheet).getByRole("button", { name: "Cancel" }));
    expect(document.body.style.overflow).toBe("hidden");
    document.body.style.overflow = "";
  });

  it("is named by the item and gives focus back to the option button when it closes", async () => {
    const user = userEvent.setup();
    seed({ optionParam: "grey.128", optionLabel: "Grey / 128 GB" });
    mount("item-phone|grey.128");
    const opener = screen.getByRole("button", { name: /Change option/ });
    await user.click(opener);
    const sheet = await screen.findByRole("dialog", { name: "Samsung Galaxy S26" });
    await user.click(within(sheet).getByRole("button", { name: "Close" }));
    expect(opener).toHaveFocus();
  });
});

