import { describe, expect, it } from "vitest";
import { combine, parseRate, parseSecond } from "../../api/rate.js";

describe("the dollar rate a seller converts at", () => {
  it("reads both sources and ignores nonsense", () => {
    expect(parseRate({ result: "success", rates: { KES: 129.123 }, time_last_update_unix: 1765800000 })).toEqual({ kesPerUsd: 129.12, updated: 1765800000000 });
    expect(parseRate({ result: "error" })).toBeNull();
    expect(parseRate({ result: "success", rates: { KES: 3 } })).toBeNull();
    expect(parseSecond({ date: "2026-12-15", usd: { kes: 129.5 } })).toEqual({ kesPerUsd: 129.5, updated: Date.parse("2026-12-15T00:00:00Z") });
    expect(parseSecond({ usd: { kes: "abc" } })).toBeNull();
  });
  it("averages two sources that agree within 2%", () => {
    expect(combine({ kesPerUsd: 129, updated: 2 }, { kesPerUsd: 130, updated: 1 })).toEqual({ kesPerUsd: 129.5, updated: 1, agreed: true });
  });
  it("gives no rate when two sources disagree (no price beats a wrong one)", () => {
    expect(combine({ kesPerUsd: 129, updated: 1 }, { kesPerUsd: 140, updated: 1 })).toBeNull();
  });
  it("uses a single source, marked as not cross-checked, and none when neither answers", () => {
    expect(combine({ kesPerUsd: 129, updated: 1 }, null)).toEqual({ kesPerUsd: 129, updated: 1, agreed: false });
    expect(combine(null, { kesPerUsd: 130, updated: 2 })).toEqual({ kesPerUsd: 130, updated: 2, agreed: false });
    expect(combine(null, null)).toBeNull();
  });
});
