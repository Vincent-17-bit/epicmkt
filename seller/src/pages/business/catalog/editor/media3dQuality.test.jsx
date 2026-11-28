import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import QualityPanel from "./Quality.jsx";
import { media3dText, media3dWarnings } from "./checks/media3d.js";

afterEach(cleanup);

const options = { axes: [{ id: "a1", label: "Colour", values: [{ id: "v-black", label: "Black" }, { id: "v-grey", label: "Grey" }] }] };

describe("3D issues in the quality panel", () => {
  it("translates every code the server sends, with or without the media3d_ prefix", () => {
    expect(media3dText("media3d_view3d_missing_poster")).toMatch(/poster picture/);
    expect(media3dText("view3d_missing_poster")).toMatch(/poster picture/);
    expect(media3dText("media3d_spin_too_few_frames")).toMatch(/at least 12/);
    expect(media3dText("spin_too_many_frames")).toMatch(/more than 72/);
    expect(media3dText("something_new")).toMatch(/needs attention/);
  });

  it("names the colour a problem belongs to, and says nothing extra for the whole item", () => {
    const rows = media3dWarnings([{ code: "media3d_view3d_missing_poster", scope: "v-black" }, { code: "media3d_spin_too_few_frames", scope: null }], options);
    expect(rows.map((r) => r.message)).toEqual(["Colour: Black. Add a poster picture, or this 3D view will not be shown.", "The spin needs at least 12 pictures."]);
    expect(new Set(rows.map((r) => r.id)).size).toBe(2);
    expect(media3dWarnings([], options)).toEqual([]);
  });

  it("shows the problems as a list that jumps to the media step, and hides the block when there are none", () => {
    const onJump = vi.fn();
    const rows = media3dWarnings([{ code: "media3d_view3d_missing_poster", scope: "v-grey" }], options);
    const { rerender } = render(<QualityPanel checks={[]} onJump={onJump} mediaIssues={rows} />);
    const list = screen.getByRole("list", { name: "3D view problems" });
    fireEvent.click(list.querySelector("button"));
    expect(list).toHaveTextContent("Colour: Grey. Add a poster picture");
    expect(onJump).toHaveBeenCalledWith("media", null);
    rerender(<QualityPanel checks={[]} onJump={onJump} mediaIssues={[]} />);
    expect(screen.queryByTestId("media3d-quality")).toBeNull();
  });
});
