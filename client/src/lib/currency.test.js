import { afterEach, describe, expect, it, vi } from "vitest";
import { getKesPerUsd, resetCurrencyForTests } from "@epicmkt/shared";
import { refreshRate } from "./currency.js";

afterEach(() => {
  resetCurrencyForTests();
  localStorage.clear();
});

const answer = (body, ok = true) => vi.fn(async () => ({ ok, json: async () => body }));

describe("refreshRate", () => {
  it("takes today's rate and remembers it", async () => {
    const fetcher = answer({ kesPerUsd: 130.5 });
    expect(await refreshRate({ fetcher, now: 1000 })).toBe(130.5);
    expect(getKesPerUsd()).toBe(130.5);
    expect(JSON.parse(localStorage.getItem("epicmkt.kesPerUsd"))).toEqual({ kesPerUsd: 130.5, at: 1000 });
  });
  it("does not ask again within a few hours", async () => {
    localStorage.setItem("epicmkt.kesPerUsd", JSON.stringify({ kesPerUsd: 128, at: 1000 }));
    const fetcher = answer({ kesPerUsd: 130 });
    expect(await refreshRate({ fetcher, now: 1000 + 60 * 60 * 1000 })).toBe(128);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("asks again once the saved rate is old", async () => {
    localStorage.setItem("epicmkt.kesPerUsd", JSON.stringify({ kesPerUsd: 128, at: 1000 }));
    const fetcher = answer({ kesPerUsd: 131 });
    expect(await refreshRate({ fetcher, now: 1000 + 7 * 60 * 60 * 1000 })).toBe(131);
  });
  it("keeps the current rate when the answer fails or is nonsense", async () => {
    expect(await refreshRate({ fetcher: answer({}, false), now: 1 })).toBeNull();
    expect(await refreshRate({ fetcher: answer({ kesPerUsd: "x" }), now: 1 })).toBeNull();
    expect(await refreshRate({ fetcher: vi.fn(async () => { throw new Error("offline"); }), now: 1 })).toBeNull();
    expect(getKesPerUsd()).toBe(129);
  });
});
