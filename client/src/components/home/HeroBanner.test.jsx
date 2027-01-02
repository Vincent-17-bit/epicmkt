import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import HeroBanner from "./HeroBanner.jsx";
import { SLIDES } from "../../data/heroSlides.js";

const view = () => render(<MemoryRouter><HeroBanner /></MemoryRouter>);

describe("HeroBanner", () => {
  it("has eight slides, each with a button and links that go somewhere", () => {
    const { container } = view();
    expect(SLIDES).toHaveLength(8);
    expect(screen.getAllByRole("button", { name: /^Show slide/ })).toHaveLength(8);
    expect(container.querySelectorAll('[aria-roledescription="slide"] a[href^="/"]')).toHaveLength(30);
  });

  it("keeps moving after a finger touches it", () => {
    vi.useFakeTimers();
    view();
    const banner = screen.getByRole("region", { name: "Highlights" });
    fireEvent.touchStart(banner);
    fireEvent.pointerEnter(banner, { pointerType: "touch" });
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.getByRole("button", { name: "Show slide 2" }).getAttribute("aria-current")).toBe("true");
    vi.useRealTimers();
  });

  it("moves with the dots and arrows, wrapping at the ends", () => {
    view();
    const current = () => screen.getAllByRole("button", { name: /^Show slide/ }).findIndex((dot) => dot.getAttribute("aria-current") === "true");
    fireEvent.click(screen.getByRole("button", { name: "Show slide 3" }));
    expect(current()).toBe(2);
    fireEvent.click(screen.getByRole("button", { name: "Show slide 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous slide" }));
    expect(current()).toBe(7);
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(current()).toBe(0);
  });
});
