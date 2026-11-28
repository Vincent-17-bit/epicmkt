import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PRODUCT_TYPES } from "@epicmkt/shared";
import * as api from "../../../../api/index.js";
import { signedInApp } from "../../../../test/utils.jsx";

const water = PRODUCT_TYPES.find((t) => t.id === "drinking-water");
vi.mock("./steps/useProductTypes.js", () => ({ useProductTypes: () => ({ types: [PRODUCT_TYPES.find((t) => t.id === "drinking-water")], planLimits: undefined, departments: [], loading: false, error: false }) }));

const realMatchMedia = window.matchMedia;
beforeEach(() => {
  window.matchMedia = (q) => {
    const m = /\((min|max)-width:\s*([\d.]+)rem\)/.exec(q);
    const edge = m ? Number(m[2]) * 16 : 0;
    return { matches: m ? (m[1] === "min" ? 1400 >= edge : 1400 <= edge) : false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false };
  };
});
afterEach(() => { window.matchMedia = realMatchMedia; vi.restoreAllMocks(); });

// A typed item the form itself accepts (the local checks are happy), so only the server's answer can hold it back.
const fillWater = async (user) => {
  await signedInApp({ pathname: "/business/catalog/new", state: { productTypeId: water.id } });
  await screen.findByRole("heading", { level: 1, name: "Add item" });
  await user.type(screen.getByLabelText(/^Name/), "Tilisi Spring Water 5L");
  await user.type(screen.getByLabelText("Price (KES)"), "250");
  await user.selectOptions(screen.getByLabelText(/Water type/), "Spring");
  await waitFor(() => expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled());
};
const published = async () => (await api.getCatalog()).items.find((i) => i.name === "Tilisi Spring Water 5L");

describe("the publish gate in the editor", () => {
  it("asks the database with publish:true before it shows the item, then publishes", async () => {
    const user = userEvent.setup();
    const check = vi.spyOn(api, "checkItem");
    await fillWater(user);
    await user.click(screen.getByRole("button", { name: "Publish" }));
    await screen.findByText("Item added and visible to customers.", {}, { timeout: 5000 });
    expect(check).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ publish: true }));
    expect((await published()).visible).toBe(true);
  });

  it("holds the item back, in the server's words, when the database finds a blocker the form did not", async () => {
    const user = userEvent.setup();
    await fillWater(user);
    vi.spyOn(api, "checkItem").mockResolvedValue({
      ok: false,
      issues: [{ code: "spec_missing", key: "treatment-method", label: "Treatment method", level: "required", message: "Treatment method is required" }],
      spec: { blockers: [], warnings: [], score: 50, canSave: true, canPublish: false, grandfathered: false },
    });
    const show = vi.spyOn(api, "bulkItems");
    await user.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText(/Item added as a draft\. Not published\. Treatment method is required\./, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(show).not.toHaveBeenCalledWith("show", expect.anything());
    expect((await published()).visible).toBe(false);
  });

  it("still tries to show the item when the question itself cannot be answered, and the table trigger stays the safety net", async () => {
    const user = userEvent.setup();
    await fillWater(user);
    vi.spyOn(api, "checkItem").mockRejectedValue(new Error("offline"));
    await user.click(screen.getByRole("button", { name: "Publish" }));
    await screen.findByText("Item added and visible to customers.", {}, { timeout: 5000 });
    expect((await published()).visible).toBe(true);
  });

  it("shows what only the database knows in the quality panel, with a jump to the 3D pictures", async () => {
    const { router } = await signedInApp("/business/catalog");
    const id = (await api.getCatalog()).items[0].id;
    vi.spyOn(api, "checkItem").mockResolvedValue({ ok: true, issues: [{ code: "media3d_view3d_missing_poster", scope: null, level: "warning" }], spec: { blockers: [], warnings: [], score: 80, canSave: true, canPublish: true, grandfathered: true } });
    await act(async () => { await router.navigate(`/business/catalog/${id}/edit`); });
    const list = await screen.findByTestId("server-issues", {}, { timeout: 8000 });
    expect(list).toHaveTextContent("Add a poster picture, or this 3D view will not be shown.");
    expect(api.checkItem).toHaveBeenCalledWith(id, expect.objectContaining({ publish: false }));
  });
});
