import { describe, expect, it, vi } from "vitest";
import { cancelMeasure, queueMeasure } from "./measureBatch.js";

const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

describe("queueMeasure", () => {
  it("runs every read before any write, in one pass", async () => {
    const order = [];
    queueMeasure("a", () => (order.push("read a"), 1), () => order.push("write a"));
    queueMeasure("b", () => (order.push("read b"), 2), () => order.push("write b"));
    await frame();
    expect(order).toEqual(["read a", "read b", "write a", "write b"]);
  });
  it("keeps only the latest job of one owner", async () => {
    const read = vi.fn(() => 0);
    queueMeasure("c", read, () => {});
    queueMeasure("c", read, () => {});
    await frame();
    expect(read).toHaveBeenCalledTimes(1);
  });
  it("drops a cancelled job", async () => {
    const read = vi.fn(() => 0);
    queueMeasure("d", read, () => {});
    cancelMeasure("d");
    await frame();
    expect(read).not.toHaveBeenCalled();
  });
});
