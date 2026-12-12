import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { setLatency } from "@epicmkt/backend";

vi.mock("../lib/imageEmbed.js", async (load) => ({ ...(await load()), embedImage: vi.fn(async () => new Array(512).fill(0.1)) }));
vi.mock("../lib/ocr.js", () => ({ readText: vi.fn(async () => "") }));
vi.mock("../api/products/imageSearch.js", () => ({ STRONG: 0.78, searchByImage: vi.fn() }));

const { default: ImageSearch } = await import("./ImageSearch.jsx");
const { embedImage } = await import("../lib/imageEmbed.js");
const { searchByImage } = await import("../api/products/imageSearch.js");
const { readText } = await import("../lib/ocr.js");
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
  readText.mockReset();
  readText.mockResolvedValue("");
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

  it("does not load the text reader when a strong match is already found", async () => {
    searchByImage.mockResolvedValue({ products: [product("a", 0.9)], demo: false });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    await screen.findByRole("heading", { name: "Closest matches" });
    expect(readText).not.toHaveBeenCalled();
  });

  it("does not load the text reader when nothing matched", async () => {
    searchByImage.mockResolvedValue({ products: [], demo: false });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    await screen.findByText("No matching products");
    expect(readText).not.toHaveBeenCalled();
  });

  it("reads packaging text when matches are weak and lifts the product whose brand it names", async () => {
    readText.mockResolvedValue("YETI Rambler 36 oz");
    searchByImage.mockResolvedValue({
      products: [{ ...product("a", 0.74), name: "Plain bottle" }, { ...product("b", 0.72), name: "Rambler", brand: "Yeti" }],
      demo: false
    });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByRole("heading", { name: "Closest matches" })).toBeInTheDocument();
    expect(readText).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("heading", { name: "Similar items" })).toBeInTheDocument();
  });

  it("keeps the results when the text reader fails", async () => {
    readText.mockRejectedValue(new Error("offline"));
    searchByImage.mockResolvedValue({ products: [product("a", 0.74)], demo: false });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByRole("heading", { name: "Similar items we found" })).toBeInTheDocument();
  });
});
