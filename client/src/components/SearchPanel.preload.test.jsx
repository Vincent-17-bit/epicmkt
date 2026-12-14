import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api/index.js", () => ({
  items: { suggest: vi.fn(async () => ({ terms: [], products: [], stores: [], categories: [], corrected: null })), getTrending: vi.fn(async () => ({ computedAt: "2026-11-16T09:02:00Z", live: false, items: [] })) },
  getCategories: vi.fn(async () => []),
  logSearch: vi.fn(),
  flash: { facets: vi.fn(async () => ({ total: 0 })) }
}));
vi.mock("../lib/imageEmbed.js", () => ({ preloadModel: vi.fn(), checkFile: vi.fn() }));

const { default: SearchPanel } = await import("./SearchPanel.jsx");
const { preloadModel } = await import("../lib/imageEmbed.js");

const mount = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <SearchPanel open onClose={vi.fn()} onSelect={vi.fn()} panelRef={createRef()} inputRef={createRef()} />
      </MemoryRouter>
    </QueryClientProvider>
  );

beforeEach(() => {
  localStorage.clear();
  preloadModel.mockClear();
});

describe("search box image model preload", () => {
  it("starts loading the image model when the box gains focus while searching products", async () => {
    mount();
    await userEvent.click(screen.getByRole("combobox"));
    expect(preloadModel).toHaveBeenCalled();
  });
  it("does not load it when searching stores", async () => {
    mount();
    await userEvent.click(screen.getByRole("radio", { name: "Stores" }));
    preloadModel.mockClear();
    await userEvent.click(screen.getByRole("combobox"));
    expect(preloadModel).not.toHaveBeenCalled();
  });
});
