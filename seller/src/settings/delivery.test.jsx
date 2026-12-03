import { beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { configureAxe } from "vitest-axe";
import { signedInApp } from "../test/utils.jsx";
import * as mock from "../api/mock.js";
import { useSettings } from "../state/settings.js";
import { useToasts } from "../state/toast.js";
import { previewLine } from "./ShopDelivery.jsx";

const axe = configureAxe({ rules: { "color-contrast": { enabled: false } } });
beforeEach(() => { useSettings.getState().reset(); useToasts.getState().clear(); });

const open = async () => {
  const view = await signedInApp("/business/settings#delivery");
  await screen.findByRole("heading", { level: 1, name: "Settings" });
  await screen.findByRole("heading", { level: 2, name: "Delivery" });
  return view;
};

describe("delivery settings", () => {
  it("starts as no delivery with a pickup preview and nothing to save", async () => {
    await open();
    expect(screen.getByRole("switch", { name: "I deliver" })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByTestId("delivery-preview")).toHaveTextContent(/^No delivery\./);
    expect(screen.getByRole("button", { name: "Save delivery" })).toBeDisabled();
    expect(screen.queryByLabelText("Delivery fee (KES)")).toBeNull();
  });

  it("turns delivery on, saves it and shows what buyers will read", async () => {
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole("switch", { name: "I deliver" }));
    expect(screen.getByTestId("delivery-preview")).toHaveTextContent("This shop delivers.");
    await user.click(screen.getByRole("button", { name: "Save delivery" }));
    await waitFor(() => expect(useToasts.getState().toasts.some((t) => t.message === "Delivery saved")).toBe(true));
    expect((await mock.getBusinessFacts()).delivers).toBe(true);
  });

  it("undo goes back to what is saved", async () => {
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole("switch", { name: "I deliver" }));
    await user.click(screen.getByRole("button", { name: "Undo changes" }));
    expect(screen.getByRole("switch", { name: "I deliver" })).toHaveAttribute("aria-checked", "false");
  });

  it("has no accessibility violations", async () => {
    const { container } = await open();
    const section = within(container).getByRole("heading", { level: 2, name: "Delivery" }).closest("section");
    const results = await axe(section);
    expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  });
});

describe("preview line", () => {
  it("says the shop delivers, or where to pick up", () => {
    expect(previewLine(true, "")).toBe("This shop delivers.");
    expect(previewLine(false, "Maseno, Kisumu")).toBe("No delivery. Pick up from the shop, Maseno, Kisumu.");
    expect(previewLine(false, "")).toBe("No delivery. Buyers pick up from the shop.");
  });
});
