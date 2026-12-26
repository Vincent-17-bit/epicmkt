import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import FlowColumns from "./FlowColumns.jsx";

const screenWidth = (rem) => {
  window.matchMedia = (q) => {
    const min = Number(/min-width:\s*([\d.]+)rem/.exec(q)?.[1] ?? 0);
    return { matches: rem >= min, addEventListener() {}, removeEventListener() {} };
  };
};
const cards = (n) => Array.from({ length: n }, (_, i) => <li key={i}>card {i + 1}</li>);
afterEach(() => { cleanup(); delete window.matchMedia; });

describe("FlowColumns", () => {
  it("is the normal grid list on tablets and up", () => {
    screenWidth(60);
    const { container } = render(<FlowColumns gridClassName="grid">{cards(4)}</FlowColumns>);
    expect(container.querySelectorAll("ul")).toHaveLength(1);
    expect(container.querySelector("ul")).toHaveClass("grid");
  });
  it("deals the cards into two columns in turn on a phone, keeping the order", () => {
    screenWidth(24);
    const { container } = render(<FlowColumns gridClassName="grid">{cards(5)}</FlowColumns>);
    const cols = [...container.querySelectorAll("ul")].map((ul) => [...ul.children].map((li) => li.textContent));
    expect(cols).toEqual([["card 1", "card 3", "card 5"], ["card 2", "card 4"]]);
  });
  it("uses three columns on a small tablet and keeps the list's label", () => {
    screenWidth(40);
    render(<FlowColumns gridClassName="grid" aria-label="Products">{cards(6)}</FlowColumns>);
    expect(screen.getByRole("group", { name: "Products" }).querySelectorAll("ul")).toHaveLength(3);
  });
  it("is the grid list when the browser cannot tell the screen width", () => {
    const { container } = render(<FlowColumns gridClassName="grid">{cards(2)}</FlowColumns>);
    expect(container.querySelectorAll("ul")).toHaveLength(1);
  });
});
