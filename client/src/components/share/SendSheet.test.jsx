import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/orderCard.js", async (load) => ({
  ...(await load()),
  pictureMode: () => "share",
  drawOrderCards: async () => [new File(["x"], "order-1.png", { type: "image/png" })]
}));
import SendSheet from "./SendSheet.jsx";

describe("what another app is handed", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is the picture and the item's details, with no link", async () => {
    const share = vi.fn().mockResolvedValue();
    vi.stubGlobal("navigator", { share });
    URL.createObjectURL = () => "blob:x";
    URL.revokeObjectURL = () => {};
    render(<SendSheet shop="Duka" greeting="Hi Duka, I'd like to order:" rows={[{ name: "Juice", specs: [{ label: "Type", value: "Pure orange" }], amount: "Qty 1", price: "KES 200" }]} onClose={() => {}} />);
    const send = screen.getByRole("button", { name: "Send", hidden: true });
    await waitFor(() => expect(send).toBeEnabled());
    fireEvent.click(send);
    const data = share.mock.calls[0][0];
    expect(Object.keys(data).sort()).toEqual(["files", "text"]);
    expect(data.files[0].type).toBe("image/png");
    expect(data.text).toBe("Hi Duka, I'd like to order:\n*Juice*\nType: Pure orange · KES 200");
  });
});
