import { describe, expect, it, vi } from "vitest";
import { nearest, startTvRemote } from "./tvRemote.js";

const at = (element, left, top) => ({ element, box: { left, top, width: 100, height: 40 } });

describe("TV remote", () => {
  it("goes to the closest thing in that direction, preferring the same line", () => {
    const from = at("here", 0, 0).box;
    const others = [at("right", 200, 0), at("diagonal", 150, 200), at("below", 0, 100)];
    expect(nearest(from, others, [1, 0])).toBe("right");
    expect(nearest(from, others, [0, 1])).toBe("below");
    expect(nearest(from, others, [-1, 0])).toBeNull();
  });

  it("only listens on a TV", () => {
    const target = { addEventListener: vi.fn() };
    startTvRemote("Mozilla/5.0 (Linux; Android 14) Chrome", target);
    expect(target.addEventListener).not.toHaveBeenCalled();
    startTvRemote("Mozilla/5.0 (SMART-TV; Linux; Tizen 7.0)", target);
    expect(target.addEventListener).toHaveBeenCalledWith("keydown", expect.any(Function));
  });
});
