import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import About from "./About.jsx";

describe("About page", () => {
  it("says what EpicMKT is and sends shoppers and businesses where they need to go", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/about"]}>
          <About />
        </MemoryRouter>
      </QueryClientProvider>
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/one tap/i);
    for (const name of ["Why we built it", "Who it is for", "How it works", "What you can do", "Trust and safety", "Worldwide"]) {
      expect(screen.getByText(name)).toBeInTheDocument();
    }
    expect(screen.getAllByRole("link", { name: /Find a business|Browse all businesses/ })[0]).toHaveAttribute("href", "/search");
    expect(screen.getByRole("link", { name: "List your business" })).toHaveAttribute("href", "/become-a-seller");
    expect(screen.getByRole("link", { name: "See all categories" })).toHaveAttribute("href", "/categories");
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
  });
});
