import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("./applications/supabaseClient", () => ({ supabase: { rpc } }));
vi.mock("./flash/mode.js", () => ({ isLive: () => true }));

const row = (id) => ({ id, name: id, price: 420, priceType: "fixed", imagePaths: [], business: { id: "b", slug: "s", name: "S" } });

beforeEach(() => rpc.mockReset());

describe("getDepartmentBrowse", () => {
  it("adds the lowest tier price to the items that have one", async () => {
    rpc.mockImplementation(async (name) =>
      name === "public_department_browse"
        ? { data: { total: 2, items: [row("a"), row("b")] }, error: null }
        : { data: [{ item_id: "a", price: "380", min_qty: 10 }], error: null }
    );
    const { getDepartmentBrowse } = await import("./departments.js");
    const { items } = await getDepartmentBrowse("food", null);
    expect(items[0].tierFrom).toEqual({ price: 380, minQty: 10 });
    expect(items[1]).not.toHaveProperty("tierFrom");
    expect(rpc).toHaveBeenCalledWith("public_items_tier_from", { p_ids: ["a", "b"] });
  });

  it("still lists the items when the tier lookup fails", async () => {
    rpc.mockImplementation(async (name) =>
      name === "public_department_browse" ? { data: { total: 1, items: [row("a")] }, error: null } : { data: null, error: { code: "PGRST202" } }
    );
    const { getDepartmentBrowse } = await import("./departments.js");
    const { items } = await getDepartmentBrowse("food", null);
    expect(items).toHaveLength(1);
    expect(items[0]).not.toHaveProperty("tierFrom");
  });
});
