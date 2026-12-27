import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ProductMedia from "./ProductMedia.jsx";

const images = [{ id: "a", url: "https://x.example/a.jpg" }, { id: "b", url: "https://x.example/b.jpg" }];

describe("share on the photo", () => {
  it("is there only when sharing is offered, and shares", () => {
    const { unmount } = render(<ProductMedia name="Speaker" images={images} />);
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
    unmount();
    const onShare = vi.fn();
    render(<ProductMedia name="Speaker" images={images} onShare={onShare} />);
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    expect(onShare).toHaveBeenCalledTimes(1);
  });

  it("is in the full view too, which closes before sharing", () => {
    const onShare = vi.fn();
    render(<ProductMedia name="Speaker" images={images} onShare={onShare} />);
    fireEvent.click(screen.getByText("Click to see full view"));
    const inViewer = screen.getAllByRole("button", { name: "Share" }).find((b) => b.closest('[role="dialog"]'));
    fireEvent.click(inViewer);
    expect(onShare).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
