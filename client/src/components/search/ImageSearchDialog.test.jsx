import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import ImageSearchDialog from "./ImageSearchDialog.jsx";

const photo = (name = "a.jpg", type = "image/jpeg") => new File(["x"], name, { type });

describe("image search dialog", () => {
  it("renders nothing when closed", () => {
    render(<ImageSearchDialog open={false} onClose={() => {}} onPick={() => {}} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("hands over an uploaded photo", () => {
    const onPick = vi.fn();
    render(<ImageSearchDialog open onClose={() => {}} onPick={onPick} />);
    expect(screen.getByRole("dialog", { name: "Search by image" })).toBeInTheDocument();
    const file = photo();
    fireEvent.change(screen.getByTestId("image-upload"), { target: { files: [file] } });
    expect(onPick).toHaveBeenCalledWith(file);
  });

  it("hands over a dropped photo", () => {
    const onPick = vi.fn();
    render(<ImageSearchDialog open onClose={() => {}} onPick={onPick} />);
    const file = photo("b.png", "image/png");
    fireEvent.drop(screen.getByText("Drag and drop a photo here").parentElement, { dataTransfer: { files: [file] } });
    expect(onPick).toHaveBeenCalledWith(file);
  });

  it("hands over a pasted image", () => {
    const onPick = vi.fn();
    render(<ImageSearchDialog open onClose={() => {}} onPick={onPick} />);
    const file = photo("", "image/png");
    const event = new Event("paste", { bubbles: true, cancelable: true });
    event.clipboardData = { items: [{ kind: "file", type: "image/png", getAsFile: () => file }] };
    document.dispatchEvent(event);
    expect(onPick).toHaveBeenCalledWith(file);
  });

  it("ignores pasted text", () => {
    const onPick = vi.fn();
    render(<ImageSearchDialog open onClose={() => {}} onPick={onPick} />);
    const event = new Event("paste", { bubbles: true });
    event.clipboardData = { items: [{ kind: "string", type: "text/plain" }] };
    document.dispatchEvent(event);
    expect(onPick).not.toHaveBeenCalled();
  });

  it("says why a file cannot be used", () => {
    const onPick = vi.fn();
    render(<ImageSearchDialog open onClose={() => {}} onPick={onPick} />);
    fireEvent.change(screen.getByTestId("image-upload"), { target: { files: [photo("a.pdf", "application/pdf")] } });
    expect(screen.getByRole("alert")).toHaveTextContent("JPG, PNG or WebP");
    fireEvent.change(screen.getByTestId("image-upload"), { target: { files: [photo("IMG.HEIC", "")] } });
    expect(screen.getByRole("alert")).toHaveTextContent("not supported");
    expect(onPick).not.toHaveBeenCalled();
  });

  it("closes on Escape, the close button and the backdrop", () => {
    const onClose = vi.fn();
    render(<ImageSearchDialog open onClose={onClose} onPick={() => {}} />);
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.mouseDown(screen.getByRole("dialog").parentElement);
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
