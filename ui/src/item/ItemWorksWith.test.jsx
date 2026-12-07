import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import ItemWorksWith from "./ItemWorksWith.jsx";

const w = { label: "Alexa", note: "Add voice control", partner: { name: "Alexa device", required: true }, result: "Alexa, turn on the lights.", fits: Array.from({ length: 10 }, (_, i) => `Model ${i + 1}`) };

describe("ItemWorksWith", () => {
  it("shows the equation, required tag and result", () => {
    render(<ItemWorksWith worksWith={w} picture="/a.jpg" />);
    expect(screen.getByRole("heading", { name: "Works with Alexa" })).toBeInTheDocument();
    expect(screen.getByText("Alexa device")).toBeInTheDocument();
    expect(screen.getByText("Required")).toBeInTheDocument();
    expect(screen.getByText(/turn on the lights/)).toBeInTheDocument();
  });

  it("folds long fits lists behind See all", () => {
    render(<ItemWorksWith worksWith={w} />);
    expect(screen.queryByText("Model 10")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "See all 10" }));
    expect(screen.getByText("Model 10")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "See less" })).toBeInTheDocument();
  });

  it("marks an optional partner and renders nothing for empty data", () => {
    const { container, rerender } = render(<ItemWorksWith worksWith={{ partner: { name: "Hub", required: false } }} />);
    expect(screen.getByText("Optional")).toBeInTheDocument();
    rerender(<ItemWorksWith worksWith={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
