import { describe, expect, it } from "vitest";
import { tierFromForStore } from "./tierFrom.js";

const db = (result) => ({ rpc: async () => result });

describe("tierFromForStore", () => {
  it("maps the shop's lowest tier prices by item", async () => {
    const map = await tierFromForStore(db({ data: [{ item_id: "a", price: "40", min_qty: 10 }] }), "shop-1");
    expect(map.get("a")).toEqual({ price: 40, minQty: 10 });
  });
  it("answers null when the database function is missing, so the caller reads by ids", async () => {
    expect(await tierFromForStore(db({ error: { code: "42883" } }), "shop-1")).toBeNull();
    expect(await tierFromForStore({ rpc: async () => { throw new Error("down"); } }, "shop-1")).toBeNull();
  });
});
