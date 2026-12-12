import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { setLatency } from "@epicmkt/backend";

vi.mock("../lib/imageEmbed.js", async (load) => ({ ...(await load()), embedImage: vi.fn(async () => new Array(512).fill(0.1)) }));
vi.mock("../api/products/imageSearch.js", () => ({ STRONG: 0.78, BEST_MARGIN: 0.05, searchByImage: vi.fn() }));

const { default: ImageSearch } = await import("./ImageSearch.jsx");
const { embedImage } = await import("../lib/imageEmbed.js");
const { searchByImage } = await import("../api/products/imageSearch.js");
const { useImageQuery } = await import("../lib/imageQuery.js");

const product = (id, similarity) => ({ id, name: `Item ${id}`, price: 100, similarity, imageUrl: null, images: [], business: { slug: "shop", name: "Shop" }, pricing: { final: 100, regular: 100 } });

const mount = () => {
  const router = createMemoryRouter([{ path: "/products/image", element: <ImageSearch /> }, { path: "*", element: <p>elsewhere</p> }], { initialEntries: ["/products/image"] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
};

beforeEach(() => {
  setLatency(0);
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  useImageQuery.getState().clear();
  embedImage.mockClear();
  searchByImage.mockReset();
});

describe("image search results", () => {
  it("asks for a photo when there is none", () => {
    mount();
    expect(screen.getByRole("group", { name: "Search by image" })).toBeInTheDocument();
  });

  it("shows one large best match with the rest below when the first is clearly ahead", async () => {
    searchByImage.mockResolvedValue({ products: [product("a", 0.92), product("b", 0.8), product("c", 0.6)], demo: false });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByRole("heading", { name: "Best match" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Other matches" })).toBeInTheDocument();
    expect(screen.getByAltText("The photo you searched with")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Filter by type" })).toBeNull();
    expect(searchByImage).toHaveBeenCalledTimes(1);
  });

  it("shows only the best match when it is the one result", async () => {
    searchByImage.mockResolvedValue({ products: [product("a", 0.9)], demo: false });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByRole("heading", { name: "Best match" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Other matches" })).toBeNull();
  });

  it("shows closest matches and similar items separately when no match is clearly ahead", async () => {
    searchByImage.mockResolvedValue({ products: [product("a", 0.9), product("b", 0.88), product("c", 0.6)], demo: false });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByRole("heading", { name: "Closest matches" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Similar items" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Best match" })).toBeNull();
  });

  it("offers type chips that filter the list when no match is clearly ahead", async () => {
    const typed = (id, sim, typeId, typeName) => ({ ...product(id, sim), typeId, typeName });
    searchByImage.mockResolvedValue({
      products: [typed("a", 0.84, "bottle", "Bottles"), typed("b", 0.83, "bottle", "Bottles"), typed("c", 0.82, "shirt", "Shirts")],
      demo: false
    });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    const nav = await screen.findByRole("navigation", { name: "Filter by type" });
    expect(screen.getAllByText(/^Item /)).toHaveLength(3);
    await act(async () => within(nav).getByRole("button", { name: /Shirts/ }).click());
    expect(screen.getAllByText(/^Item /)).toHaveLength(1);
    expect(screen.getByText("Item c")).toBeInTheDocument();
    expect(within(nav).getByRole("button", { name: /Shirts/ })).toHaveAttribute("aria-pressed", "true");
    await act(async () => within(nav).getByRole("button", { name: /All/ }).click());
    expect(screen.getAllByText(/^Item /)).toHaveLength(3);
  });

  it("shows no chips when the results are untyped or one type", async () => {
    searchByImage.mockResolvedValue({ products: [product("a", 0.84), product("b", 0.83)], demo: false });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    await screen.findByRole("heading", { name: "Closest matches" });
    expect(screen.queryByRole("navigation", { name: "Filter by type" })).toBeNull();
  });

  it("says so when nothing is close", async () => {
    searchByImage.mockResolvedValue({ products: [], demo: false });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByText("No matching products")).toBeInTheDocument();
  });

  it("shows a readable error and retries", async () => {
    searchByImage.mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce({ products: [product("a", 0.9)], demo: false });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be completed");
    await act(async () => screen.getByRole("button", { name: "Try again" }).click());
    await waitFor(() => expect(screen.getByRole("heading", { name: "Best match" })).toBeInTheDocument());
  });
});
