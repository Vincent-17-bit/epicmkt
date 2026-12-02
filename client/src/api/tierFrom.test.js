import { describe, expect, it, vi } from "vitest";
import { tierFromFor, tierFromOf } from "./tierFrom.js";

const client = (result) => ({ rpc: vi.fn(async () => result) });

describe("tierFromFor", () => {
  it("returns the lowest tier price by item, asking once with unique ids", async () => {
    const supabase = client({ data: [{ item_id: "a", price: "380.00", min_qty: 10 }], error: null });
    const lows = await tierFromFor(supabase, ["a", "b", "a", null]);
    expect(lows.get("a")).toEqual({ price: 380, minQty: 10 });
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
    expect(supabase.rpc).toHaveBeenCalledWith("public_items_tier_from", { p_ids: ["a", "b"] });
  });

  it("asks for at most 200 ids, and not at all for none", async () => {
    const supabase = client({ data: [], error: null });
    await tierFromFor(supabase, Array.from({ length: 300 }, (_, i) => `i${i}`));
    expect(supabase.rpc.mock.calls[0][1].p_ids).toHaveLength(200);
    expect((await tierFromFor(supabase, [])).size).toBe(0);
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
  });

  it("treats an error, a missing function or a thrown call as no tier prices", async () => {
    expect((await tierFromFor(client({ data: null, error: { code: "PGRST202" } }), ["a"])).size).toBe(0);
    expect((await tierFromFor({ rpc: async () => { throw new Error("offline"); } }, ["a"])).size).toBe(0);
  });

  it("tierFromOf spreads only for an item that has one", () => {
    const lows = new Map([["a", { price: 1, minQty: 2 }]]);
    expect(tierFromOf(lows, "a")).toEqual({ tierFrom: { price: 1, minQty: 2 } });
    expect(tierFromOf(lows, "b")).toEqual({});
  });
});
