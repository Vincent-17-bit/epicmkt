import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const toggle = vi.fn();
vi.mock("./useItemSave.js", () => ({ useItemSave: (ctx) => (ctx.noSave ? null : { saved: ctx.saved ?? false, toggle, label: "Save Tee" }) }));
const { default: OrderNow } = await import("./OrderNow.jsx");

const ctx = (over = {}) => ({ orderHref: "https://wa.me/254700000000", order: { total: 1500 }, onChat: () => () => {}, ...over });

describe("Order now row", () => {
  it("puts Save beside Order now, and saving uses the page's own choice", async () => {
    render(<OrderNow ctx={ctx()} />);
    expect(screen.getByTestId("order-whatsapp-inline")).toBeTruthy();
    await userEvent.click(screen.getByTestId("save-inline"));
    expect(toggle).toHaveBeenCalledTimes(1);
  });
  it("shows the saved state to assistive tech", () => {
    render(<OrderNow ctx={ctx({ saved: true })} />);
    expect(screen.getByTestId("save-inline").getAttribute("aria-pressed")).toBe("true");
  });
  it("Save stands alone when there is no order link", () => {
    render(<OrderNow ctx={ctx({ orderHref: null })} />);
    expect(screen.queryByTestId("order-whatsapp-inline")).toBeNull();
    expect(screen.getByTestId("save-inline")).toBeTruthy();
  });
  it("renders nothing visible in a seller's preview (no save, no order link)", () => {
    const { container } = render(<OrderNow ctx={ctx({ orderHref: null, noSave: true })} />);
    expect(container.querySelector("button, a")).toBeNull();
  });
});
