import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearContentCache } from "../hooks/useContent.js";

const api = vi.hoisted(() => ({ getLegalDoc: vi.fn(), getSiteFaqs: vi.fn() }));
vi.mock("../api/content/index.js", () => api);
vi.mock("../components/layout/PageBreadcrumbs.jsx", () => ({ default: () => null }));

import Faq from "./Faq.jsx";
import Terms from "./Terms.jsx";

const view = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("Terms and FAQ read the database", () => {
  beforeEach(() => { clearContentCache(); vi.clearAllMocks(); });

  it("keeps the built-in text when the database has nothing or fails", async () => {
    api.getLegalDoc.mockResolvedValue(null);
    api.getSiteFaqs.mockRejectedValue(new Error("offline"));
    view(<Terms />);
    view(<Faq />);
    await waitFor(() => expect(api.getLegalDoc).toHaveBeenCalled());
    expect(screen.getAllByText(/Acceptance of these terms/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Frequently asked questions/).length).toBeGreaterThan(0);
  });

  it("shows database terms with sections from ## headings", async () => {
    api.getLegalDoc.mockResolvedValue({ title: "Terms", body: "## Custom clause\n\nHello **world**.", key_points: ["Short. Version of it."] });
    api.getSiteFaqs.mockResolvedValue(null);
    view(<Terms />);
    await waitFor(() => expect(screen.getAllByText("Custom clause").length).toBeGreaterThan(0));
    expect(screen.getAllByText("world")[0].tagName).toBe("STRONG");
    expect(screen.queryAllByText(/Acceptance of these terms/)).toHaveLength(0);
  });

  it("shows database FAQ groups", async () => {
    api.getLegalDoc.mockResolvedValue(null);
    api.getSiteFaqs.mockResolvedValue({ groups: [{ id: "g1", title: "Group One", items: [{ id: "q1", q: "Why a database?", a: "So admins can edit." }] }] });
    view(<Faq />);
    await waitFor(() => expect(screen.getAllByText("Group One").length).toBeGreaterThan(0));
    expect(screen.getAllByText(/Why a database\?/).length).toBeGreaterThan(0);
  });
});
