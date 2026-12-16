import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

vi.mock("../api/index.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getCategories: vi.fn().mockResolvedValue([
    { id: "barbershops", name: "Barbershops", blurb: "Cuts and shaves", icon: "scissors", count: 3 },
    { id: "chemists", name: "Chemists", blurb: "Pharmacies", icon: "pills", count: 1 }
  ])
}));

import Categories from "./Categories.jsx";

const mount = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/categories"]}>
        <Categories />
      </MemoryRouter>
    </QueryClientProvider>
  );

describe("Categories page", () => {
  it("lists every category with its count and links to it", async () => {
    mount();
    const link = await screen.findByRole("link", { name: /Barbershops/ });
    expect(link).toHaveAttribute("href", "/c/barbershops");
    expect(screen.getByText("3 listings")).toBeInTheDocument();
    expect(screen.getByText("1 listing")).toBeInTheDocument();
  });

  it("narrows the list as you type, and says when nothing matches", async () => {
    mount();
    await screen.findByRole("link", { name: /Barbershops/ });
    await userEvent.type(screen.getByRole("searchbox", { name: "Find a category" }), "chem");
    expect(screen.queryByRole("link", { name: /Barbershops/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Chemists/ })).toBeInTheDocument();
    await userEvent.clear(screen.getByRole("searchbox"));
    await userEvent.type(screen.getByRole("searchbox"), "zzz");
    expect(await screen.findByText(/No category matches "zzz"/)).toBeInTheDocument();
  });
});
