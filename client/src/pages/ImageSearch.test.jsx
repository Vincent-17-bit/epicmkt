import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { setLatency } from "@epicmkt/backend";

vi.mock("../lib/imageEmbed.js", async (load) => ({ ...(await load()), embedImage: vi.fn(async () => new Array(512).fill(0.1)) }));
vi.mock("../api/products/imageSearch.js", () => ({ STRONG: 0.78, searchByImage: vi.fn() }));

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

  it("shows closest matches and similar items separately", async () => {
    searchByImage.mockResolvedValue({ products: [product("a", 0.9), product("b", 0.6)], demo: false });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByRole("heading", { name: "Closest matches" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Similar items" })).toBeInTheDocument();
    expect(screen.getByAltText("The photo you searched with")).toBeInTheDocument();
    expect(searchByImage).toHaveBeenCalledTimes(1);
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
    await waitFor(() => expect(screen.getByRole("heading", { name: "Closest matches" })).toBeInTheDocument());
  });
});
