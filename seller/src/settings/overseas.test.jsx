import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import * as api from "../api/index.js";
import ShopOverseas, { overseasPreview } from "./ShopOverseas.jsx";

const wrap = (ui, path = "/") => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><MemoryRouter initialEntries={[path]}><Routes><Route path="/" element={ui} /><Route path="/item/:itemId" element={ui} /></Routes></MemoryRouter></QueryClientProvider>);
};

describe("overseas shipping settings", () => {
  beforeEach(async () => { await api.login?.("es100001", "Demo-Passw0rd"); await api.setShipping({ ships: false, countries: [] }); });

  it("says nothing is shown while overseas is off", () => {
    expect(overseasPreview({ ships: false, countries: [], note: "" })).toBe("No overseas shipment.");
    expect(overseasPreview({ ships: true, countries: ["ZA", "IN"], note: "Courier" })).toBe("Overseas shipment: South Africa, India. Courier");
  });

  it("a seller turns it on, picks a country and saves", async () => {
    const user = userEvent.setup();
    wrap(<ShopOverseas />);
    await user.click(await screen.findByRole("switch", { name: "I ship overseas" }));
    await user.click(await screen.findByRole("checkbox", { name: "South Africa" }));
    expect(screen.getByRole("button", { name: "Remove South Africa" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Save overseas shipment" }));
    await waitFor(async () => expect((await api.getShipping()).countries).toEqual(["ZA"]));
  });

  it("saving with no country is refused with a reason", async () => {
    const user = userEvent.setup();
    wrap(<ShopOverseas />);
    await user.click(await screen.findByRole("switch", { name: "I ship overseas" }));
    await user.click(screen.getByRole("button", { name: "Save overseas shipment" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/at least one country/);
  });
});
