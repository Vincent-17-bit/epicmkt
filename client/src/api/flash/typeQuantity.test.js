import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ data: null, error: null }));
vi.mock("../applications/supabaseClient", () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.data, error: state.error }) }) }) }) }
}));
vi.mock("../index.js", () => ({ getServerTime: async () => Date.now() }));

const { typeQuantity, measuredBy } = await import("./live.js");

beforeEach(() => {
  state.data = null;
  state.error = null;
});

describe("typeQuantity", () => {
  it("reads the mode and the type's own minimum and step", async () => {
    state.data = { quantity_mode: "measure", extras: { measureUnit: "kg", measureMin: 0.5, measureStep: 0.5 } };
    expect(await typeQuantity("loose-cereals-pulses")).toEqual({ mode: "measure", rule: { min: 0.5, step: 0.5, unit: "kg" } });
  });

  it("a step alone makes the minimum one step", async () => {
    state.data = { quantity_mode: "measure", extras: { measureStep: 5, measureUnit: "L" } };
    expect((await typeQuantity("water-by-litre")).rule).toEqual({ min: 5, step: 5, unit: "L" });
  });

  it("a type with no step keeps the default rule", async () => {
    state.data = { quantity_mode: "measure", extras: { measureUnit: "kg" } };
    expect(await typeQuantity("meat-by-weight")).toEqual({ mode: "measure", rule: null });
  });

  it("no type or a failure means no mode and no rule", async () => {
    expect(await typeQuantity(null)).toEqual({ mode: null, rule: null });
    state.error = { message: "x" };
    expect(await typeQuantity("any")).toEqual({ mode: null, rule: null });
  });
});

describe("measuredBy", () => {
  const rule = { min: 0.5, step: 0.5, unit: "kg" };

  it("gives a measured item its quantity, the item's own price unit first", () => {
    expect(measuredBy({ unit: "kg" }, { mode: "measure", rule })).toEqual({ quantity: { min: 0.5, step: 0.5, unit: "kg" } });
    expect(measuredBy({}, { mode: "measure", rule: { ...rule, unit: "L" } })).toEqual({ quantity: { min: 0.5, step: 0.5, unit: "L" } });
  });

  it("adds nothing for other modes or when the type has no rule", () => {
    expect(measuredBy({}, { mode: "units", rule })).toEqual({});
    expect(measuredBy({}, { mode: "measure", rule: null })).toEqual({});
  });
});
