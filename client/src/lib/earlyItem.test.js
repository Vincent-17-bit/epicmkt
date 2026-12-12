import { beforeEach, describe, expect, it, vi } from "vitest";
const getDetail = vi.fn();
vi.mock("../api/index.js", () => ({ items: { getDetail: (...a) => getDetail(...a) } }));
const { startEarlyItem, takeEarlyItem } = await import("./earlyItem.js");

beforeEach(() => { getDetail.mockReset(); });

describe("early item read", () => {
  it("is started once, handed over once, and asked by the store's slug", async () => {
    getDetail.mockResolvedValue({ id: "i1" });
    startEarlyItem("shop", "i1");
    startEarlyItem("shop", "i1");
    expect(getDetail).toHaveBeenCalledTimes(1);
    expect(getDetail).toHaveBeenCalledWith("i1", { businessId: "shop" });
    expect(await takeEarlyItem("shop", "i1")).toEqual({ id: "i1" });
    expect(await takeEarlyItem("shop", "i1")).toBeNull();
  });
  it("gives nothing for another item or store, and drops a failed read so the normal read reports it", async () => {
    getDetail.mockRejectedValue(new Error("nf"));
    startEarlyItem("shop", "i2");
    expect(await takeEarlyItem("shop", "other")).toBeNull();
    expect(await takeEarlyItem("shop", "i2")).toBeNull();
  });
});
