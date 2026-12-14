import { describe, expect, it } from "vitest";
import { formatEntry } from "./money.js";

describe("a price on the dashboard", () => {
  it("is in shillings as stored", () => {
    expect(formatEntry(1290, "KES", 129)).toBe("KES 1,290");
    expect(formatEntry(1290.5, "KES", 129)).toBe("KES 1,290.50");
  });
  it("is a converted estimate in dollars", () => {
    expect(formatEntry(1290, "USD", 129)).toBe("≈ USD 10.00");
    expect(formatEntry(64.5, "USD", 129)).toBe("≈ USD 0.50");
  });
  it("leaves a missing price alone", () => {
    expect(formatEntry(null, "USD", 129)).not.toMatch(/USD/);
  });
});
