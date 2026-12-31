import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { emptyPage, pageErrors, pageOf, pagePayload, pendingKeys } from "./page.js";
import { savePage } from "./saveFallback.js";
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

const ID = "8c1f0c1e-0000-4000-8000-000000000001";

describe("the other product's picture", () => {
  const base = { ...worksWithForm(null), partner: "Alexa device" };
  const extras = (url = null) => ({ add: vi.fn(async () => ({ key: "extra-1" })), pic: (ref) => (ref && url ? { url } : null) });

  it("reads a stored picture back and sends it again, or sends the one uploaded on this Save", () => {
    const stored = { partner: { name: "Hub", required: true, image: ID } };
    const page = pageOf({ worksWith: stored });
    expect(page.worksWith.photo).toEqual({ mediaId: ID });
    expect(pagePayload(form(page.worksWith)).worksWith).toEqual(stored);
    const waiting = { ...base, photo: { pending: "extra-1" } };
    expect(pendingKeys(form(waiting))).toEqual(["extra-1"]);
    expect(pagePayload(form(waiting), { extra: { "extra-1": ID } }).worksWith.partner.image).toBe(ID);
    expect(pagePayload(form(waiting)).worksWith.partner).not.toHaveProperty("image");
    expect(pendingKeys(form({ ...waiting, partner: " " }))).toEqual([]);
  });

  it("is offered once the product has a name, adds and removes a file, and shows in the preview", async () => {
    const onChange = vi.fn();
    const x = extras("blob:pic");
    const { rerender, container } = render(<WorksWithEditor value={worksWithForm(null)} onChange={onChange} extras={x} />);
    expect(container.querySelector('input[type="file"]').disabled).toBe(true);
    rerender(<WorksWithEditor value={base} onChange={onChange} extras={x} />);
    const file = new File(["x"], "hub.png", { type: "image/png" });
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file] } });
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ photo: { pending: "extra-1" } })));
    rerender(<WorksWithEditor value={{ ...base, photo: { pending: "extra-1" } }} onChange={onChange} extras={x} />);
    expect(screen.getByAltText("Picture of Alexa device").getAttribute("src")).toBe("blob:pic");
    expect(container.querySelectorAll('img[src="blob:pic"]').length).toBe(2);
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ photo: null }));
  });

  it("says why a file was refused", async () => {
    const x = { add: vi.fn(async () => ({ error: "Use a JPG, PNG or WebP picture." })), pic: () => null };
    const { container } = render(<WorksWithEditor value={base} onChange={() => {}} extras={x} />);
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [new File(["x"], "a.gif", { type: "image/gif" })] } });
    expect((await screen.findByRole("alert")).textContent).toMatch(/JPG, PNG or WebP/);
  });

  it("saves the rest of the page when the database does not take a picture yet", async () => {
    const page = { notices: [], worksWith: { partner: { name: "Hub", required: true, image: ID } } };
    const save = vi.fn().mockRejectedValueOnce({ code: "invalid_works_with" }).mockResolvedValue({});
    expect(await savePage(save, page)).toEqual({ droppedPartnerImage: true });
    expect(save).toHaveBeenLastCalledWith({ notices: [], worksWith: { partner: { name: "Hub", required: true } } });
    await expect(savePage(vi.fn().mockRejectedValue({ code: "item_not_found" }), page)).rejects.toMatchObject({ code: "item_not_found" });
  });
});
