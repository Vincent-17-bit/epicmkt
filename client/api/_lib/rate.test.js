import { describe, expect, it } from "vitest";
import { parseRate } from "./rate.js";

const ok = { result: "success", time_last_update_unix: 1765411200, rates: { KES: 129.1234, USD: 1 } };

describe("parseRate", () => {
  it("reads the shilling rate and when it was set", () => {
    expect(parseRate(ok)).toEqual({ kesPerUsd: 129.12, updated: 1765411200000 });
  });
  it("refuses an error answer, a missing rate and an absurd one", () => {
    expect(parseRate({ result: "error", "error-type": "quota-reached" })).toBeNull();
    expect(parseRate({ result: "success", rates: {} })).toBeNull();
    expect(parseRate({ ...ok, rates: { KES: 0 } })).toBeNull();
    expect(parseRate({ ...ok, rates: { KES: 5 } })).toBeNull();
    expect(parseRate({ ...ok, rates: { KES: 99999 } })).toBeNull();
    expect(parseRate(null)).toBeNull();
  });
  it("copes with a missing update time", () => {
    expect(parseRate({ ...ok, time_last_update_unix: undefined }).updated).toBeNull();
  });
});
