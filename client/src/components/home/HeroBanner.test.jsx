import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import HeroBanner from "./HeroBanner.jsx";
import { SLIDES } from "../../data/heroSlides.js";

const view = () => render(<MemoryRouter><HeroBanner /></MemoryRouter>);

describe("HeroBanner", () => {
  it("has seven slides, each with a button and three tiles that go somewhere", () => {
    const { container } = view();
    expect(SLIDES).toHaveLength(7);
    expect(screen.getAllByRole("button", { name: /^Show slide/ })).toHaveLength(7);
    expect(container.querySelectorAll('[aria-roledescription="slide"] a[href^="/"]')).toHaveLength(28);
  });

  it("moves with the dots and arrows, wrapping at the ends", () => {
    view();
    const current = () => screen.getAllByRole("button", { name: /^Show slide/ }).findIndex((dot) => dot.getAttribute("aria-current") === "true");
    fireEvent.click(screen.getByRole("button", { name: "Show slide 3" }));
    expect(current()).toBe(2);
    fireEvent.click(screen.getByRole("button", { name: "Show slide 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous slide" }));
    expect(current()).toBe(6);
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(current()).toBe(0);
  });
});
