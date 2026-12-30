import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { emptyPage, pageErrors, pageOf, pagePayload } from "./page.js";
import WorksWithEditor from "./WorksWithEditor.jsx";
import { worksWithForm } from "@epicmkt/shared";

const form = (worksWith) => ({ includes: [], includeMedia: [], page: { ...emptyPage(), worksWith } });

describe("works with in the page form", () => {
  it("sends nothing when blank and the clean value when filled", () => {
    expect(pagePayload(form(worksWithForm(null))).worksWith).toBeNull();
    const w = { ...worksWithForm(null), partner: "Alexa device", label: "Alexa", fits: ["Echo Dot"] };
    expect(pagePayload(form(w)).worksWith).toEqual({ label: "Alexa", partner: { name: "Alexa device", required: true }, fits: ["Echo Dot"] });
  });

  it("flags a result with no device", () => {
    expect(pageErrors(form({ ...worksWithForm(null), result: "Does things" })).worksWith.partner).toBeTruthy();
  });

  it("reads the stored value back into the form", () => {
    const page = pageOf({ worksWith: { partner: { name: "Hub", required: false }, fits: ["A"] } });
    expect(page.worksWith).toMatchObject({ partner: "Hub", required: false, fits: ["A"] });
  });
});

describe("WorksWithEditor", () => {
  it("offers quick picks and adds fits as chips", () => {
    const onChange = vi.fn();
    render(<WorksWithEditor value={worksWithForm(null)} onChange={onChange} partners={["Alexa device"]} focusOn={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Alexa device" }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ partner: "Alexa device", label: "Alexa" }));
    fireEvent.change(screen.getByLabelText(/Compatible with/), { target: { value: "Fielder, Axio" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ fits: ["Fielder", "Axio"] }));
  });

  it("moves the heading name with the quick pick, but keeps one the seller typed", () => {
    const onChange = vi.fn();
    const props = { onChange, partners: ["Alexa device", "Google Home"], focusOn: () => {} };
    const { rerender } = render(<WorksWithEditor {...props} value={{ ...worksWithForm(null), partner: "Alexa device", label: "Alexa" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Google Home" }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ partner: "Google Home", label: "Google Home" }));
    rerender(<WorksWithEditor {...props} value={{ ...worksWithForm(null), partner: "Alexa device", label: "Voice" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Google Home" }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ label: "Voice" }));
  });
});
