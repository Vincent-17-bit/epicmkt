import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readVerdict, verdictText } from "./serverCheck.js";
import { blockedMessage, errorText } from "../../../../lib/errors.js";
import { ApiError } from "../../../../api/errors.js";
import QualityPanel from "./Quality.jsx";

const blocked = (list) => new ApiError("publish_blocked", "publish_blocked", { details: JSON.stringify(list) });

describe("publish_blocked in words", () => {
  it("lists the server's reasons, from errorText and from blockedMessage", () => {
    const e = blocked([{ key: "a", label: "A", message: "Treatment method is required" }, { key: "b", label: "B", message: "Brand is required" }]);
    expect(errorText(e)).toBe("Not published. Treatment method is required. Brand is required.");
    expect(blockedMessage(e)).toBe(errorText(e));
  });
  it("falls back to the label, and to a plain sentence when the detail is missing or not JSON", () => {
    expect(errorText(blocked([{ key: "a", label: "Brand" }]))).toBe("Not published. Brand.");
    expect(errorText(new ApiError("publish_blocked", "publish_blocked", { details: "not json" }))).toBe("Not published. Some required details are missing.");
    expect(errorText(new ApiError("publish_blocked"))).toBe("Not published. Some required details are missing.");
  });
  it("is null for any other error", () => {
    expect(blockedMessage(new ApiError("invalid_name"))).toBeNull();
  });
});

describe("readVerdict", () => {
  it("turns spec_* issues into blockers that jump to their row", () => {
    const v = readVerdict({ ok: false, issues: [{ code: "spec_missing", key: "brand", label: "Brand", level: "required", message: "Brand is required" }], spec: { score: 40, canPublish: false, grandfathered: false, blockers: [], warnings: [] } });
    expect(v.ok).toBe(false);
    expect(v.blockers).toEqual([expect.objectContaining({ code: "spec_missing", message: "Brand is required", step: "basics", focus: "row-brand" })]);
    expect(v.score).toBe(40);
    expect(verdictText(v)).toBe("Not published. Brand is required.");
  });
  it("turns media3d_* issues into warnings that jump to the 3D pictures, and drops codes it has no words for", () => {
    const v = readVerdict({ ok: true, issues: [{ code: "media3d_view3d_missing_poster", scope: null, level: "warning" }, { code: "media3d_unheard_of" }], spec: { blockers: [], warnings: [] } });
    expect(v.ok).toBe(true);
    expect(v.blockers).toEqual([]);
    expect(v.warnings).toEqual([expect.objectContaining({ step: "media", focus: "media3d", message: "Add a poster picture, or this 3D view will not be shown." })]);
  });
  it("shows a save refusal (a plain code) as a blocker in the words errorText has for it", () => {
    const v = readVerdict({ ok: false, issues: [{ code: "invalid_name" }] });
    expect(v.blockers).toHaveLength(1);
    expect(v.blockers[0].message).toBe(errorText({ code: "invalid_name" }));
  });
  it("copes with an empty or missing answer", () => {
    expect(readVerdict(undefined)).toEqual(expect.objectContaining({ ok: false, blockers: [], warnings: [], asked: false }));
    expect(verdictText(readVerdict({ ok: true, issues: [] }))).toBe("");
  });
  it("caps the sentence at three reasons", () => {
    const issues = [1, 2, 3, 4, 5].map((n) => ({ code: "spec_missing", key: `k${n}`, message: `Row ${n} is required` }));
    expect(verdictText(readVerdict({ ok: false, issues }))).toBe("Not published. Row 1 is required. Row 2 is required. Row 3 is required. And 2 more.");
  });
});

describe("QualityPanel server issues", () => {
  it("lists them and jumps to the step and field they name", async () => {
    const jumps = [];
    render(<QualityPanel checks={[]} onJump={(s, f) => jumps.push([s, f])} serverIssues={[{ id: "x", message: "Add a poster picture, or this 3D view will not be shown.", step: "media", focus: "media3d" }]} />);
    await userEvent.click(await screen.findByRole("button", { name: /Add a poster picture/ }));
    expect(jumps).toEqual([["media", "media3d"]]);
  });
  it("renders nothing extra when there are none", () => {
    render(<QualityPanel checks={[]} onJump={() => {}} />);
    expect(screen.queryByTestId("server-issues")).toBeNull();
  });
});
