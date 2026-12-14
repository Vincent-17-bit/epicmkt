import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../MediaSlot.jsx", () => ({ default: () => <div data-testid="slot" /> }));
vi.mock("../GalleryEditor.jsx", () => ({ default: () => null }));
vi.mock("./Media3dSection.jsx", () => ({ default: () => null }));
vi.mock("../../../../../lib/usePlanFeatures.js", () => ({ usePlanFeatures: () => ({ threeD: false }) }));

import MediaStep from "./MediaStep.jsx";

describe("MediaStep", () => {
  it("asks for a clear main photo on a plain background, above the photo grid", () => {
    render(<MediaStep media={{ tiles: [] }} busy={false} form={{}} />);
    const tip = screen.getByText(/clear shot of the item on its own against a plain background/);
    expect(tip).toBeInTheDocument();
    expect(tip.compareDocumentPosition(screen.getByTestId("slot")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps the existing Media section and its reason", () => {
    render(<MediaStep media={{ tiles: [] }} busy={false} form={{}} />);
    expect(screen.getByText("Items with clear photos get far more taps and messages.")).toBeInTheDocument();
    expect(screen.getByTestId("slot")).toBeInTheDocument();
  });
});
