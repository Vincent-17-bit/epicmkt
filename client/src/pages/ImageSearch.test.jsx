import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { setLatency } from "@epicmkt/backend";

vi.mock("../lib/imageEmbed.js", async (load) => ({ ...(await load()), embedImageStaged: vi.fn(async () => ({ embedding: new Array(512).fill(0.1), colors: ["red"], refine: vi.fn(async () => ({ embedding: new Array(512).fill(0.3), crops: [new Array(512).fill(0.2)] })) })) }));
vi.mock("../lib/imageFeedback.js", async (load) => ({ ...(await load()), sendFeedback: vi.fn() }));
vi.mock("../api/products/imageSearch.js", () => ({ STRONG: 0.78, BEST_MARGIN: 0.05, searchByImage: vi.fn(), warmCatalog: vi.fn() }));

const { default: ImageSearch } = await import("./ImageSearch.jsx");
const { embedImageStaged: embedImage } = await import("../lib/imageEmbed.js");
const { searchByImage } = await import("../api/products/imageSearch.js");
const { useImageQuery } = await import("../lib/imageQuery.js");
const { sendFeedback } = await import("../lib/imageFeedback.js");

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
  sendFeedback.mockClear();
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
    expect(screen.getByRole("heading", { name: "More like this" })).toBeInTheDocument();
    expect(screen.getByAltText("The photo you searched with")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Filter by type" })).toBeNull();
    expect(searchByImage).toHaveBeenCalledTimes(1);
  });

  it("shows the first result at once and refines it with the extra crops in the background", async () => {
    const crops = [new Array(512).fill(0.2)];
    searchByImage.mockResolvedValueOnce({ products: [product("a", 0.84), product("b", 0.83)], demo: false }).mockResolvedValueOnce({ products: [product("a", 0.9), product("b", 0.7)], demo: false });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByRole("heading", { name: "Best match" })).toBeInTheDocument();
    await waitFor(() => expect(searchByImage).toHaveBeenCalledTimes(2));
    expect(sendFeedback).toHaveBeenCalledTimes(1);
    expect(searchByImage.mock.calls[0][1]).toEqual({ colors: ["red"] });
    expect(searchByImage.mock.calls[1][0]).toEqual(new Array(512).fill(0.3));
    expect(searchByImage.mock.calls[1][1]).toEqual({ crops, colors: ["red"] });
  });

  it("does not say it is the first time while nothing is being downloaded", async () => {
    embedImage.mockImplementationOnce(() => new Promise(() => {}));
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByText("Finding similar items")).toBeInTheDocument();
    expect(screen.queryByText(/first time on this device/)).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("says it is getting ready, with progress, only while the model downloads", async () => {
    embedImage.mockImplementationOnce((file, { onProgress }) => {
      onProgress(40);
      return new Promise(() => {});
    });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByText("Getting image search ready")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    expect(screen.getByText(/first time on this device/)).toBeInTheDocument();
  });

  it("shows only the best match when it is the one result", async () => {
    searchByImage.mockResolvedValue({ products: [product("a", 0.9)], demo: false });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByRole("heading", { name: "Best match" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "More like this" })).toBeNull();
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

  it("shows only products named like the best match, including ones the photo search did not return", async () => {
    const named = (id, name, sim) => ({ ...product(id, sim), name });
    searchByImage.mockResolvedValue({
      products: [named("a", "Obama Smoothline Pen", 0.95), named("b", "Ballpoint Pen", 0.8)],
      catalog: () => [named("a", "Obama Smoothline Pen", 0), named("c", "Obama Smoothline Pen Blue", 0), named("b", "Ballpoint Pen", 0)],
      demo: false
    });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByRole("heading", { name: "Best match" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "More like this" })).toBeInTheDocument();
    expect(screen.getByText("Obama Smoothline Pen Blue")).toBeInTheDocument();
    expect(screen.queryByText("Ballpoint Pen")).toBeNull();
  });

  it("shows just the best match when nothing else has its name", async () => {
    const named = (id, name, sim) => ({ ...product(id, sim), name });
    searchByImage.mockResolvedValue({
      products: [named("a", "Steel Water Bottle", 0.95), named("b", "Ceramic Mug", 0.8)],
      catalog: () => [named("a", "Steel Water Bottle", 0), named("b", "Ceramic Mug", 0)],
      demo: false
    });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByRole("heading", { name: "Best match" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "More like this" })).toBeNull();
    expect(screen.queryByText("Ceramic Mug")).toBeNull();
  });

  it("does not narrow by name when no match is clearly ahead", async () => {
    const named = (id, name, sim) => ({ ...product(id, sim), name });
    searchByImage.mockResolvedValue({
      products: [named("a", "Steel Water Bottle", 0.9), named("b", "Ceramic Mug", 0.88)],
      catalog: () => [named("a", "Steel Water Bottle", 0), named("b", "Ceramic Mug", 0)],
      demo: false
    });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByRole("heading", { name: "Closest matches" })).toBeInTheDocument();
    expect(screen.getByText("Ceramic Mug")).toBeInTheDocument();
  });

  it("never highlights a restricted match and lists it under a notice", async () => {
    const named = (id, name, sim, restricted = false) => ({ ...product(id, sim), name, restricted });
    searchByImage.mockResolvedValue({ products: [named("a", "Vitamin C 500", 0.95, true), named("b", "Ceramic Mug", 0.7)], catalog: () => [], demo: false });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByRole("heading", { name: "Similar" })).toBeInTheDocument();
    expect(screen.getByText("These look similar to your photo. Check the product name and strength before you buy.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Best match" })).toBeNull();
    expect(screen.getByText("Vitamin C 500")).toBeInTheDocument();
  });

  it("lists variants without a best match when sizes of one product compete", async () => {
    const named = (id, name, sim) => ({ ...product(id, sim), name });
    searchByImage.mockResolvedValue({ products: [named("a", "Tee Large", 0.95), named("b", "Tee Small", 0.9)], catalog: () => [], demo: false });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByRole("heading", { name: "Closest matches" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Best match" })).toBeNull();
    expect(screen.getByText("Tee Small")).toBeInTheDocument();
  });

  describe("shopper feedback", () => {
    const start = () => act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));

    it("reports what was shown first once per search, with a random id and the layout", async () => {
      searchByImage.mockResolvedValue({ products: [product("a", 0.95), product("b", 0.7)], catalog: () => [], demo: false });
      start();
      mount();
      await screen.findByRole("heading", { name: "Best match" });
      await waitFor(() => expect(sendFeedback).toHaveBeenCalledTimes(1));
      const call = sendFeedback.mock.calls[0][0];
      expect(call).toMatchObject({ event: "shown", rank: 1, layout: "best" });
      expect(call.item.id).toBe("a");
      expect(call.searchId).toMatch(/^[0-9a-f-]{36}$/);
    });

    it("reports an open with the position of the tile and the same search id", async () => {
      searchByImage.mockResolvedValue({ products: [product("a", 0.95), { ...product("b", 0.7), name: "Item a" }], catalog: () => [{ ...product("b", 0), name: "Item a" }], demo: false });
      start();
      mount();
      await screen.findByRole("heading", { name: "Best match" });
      await waitFor(() => expect(sendFeedback).toHaveBeenCalledTimes(1));
      const link = screen.getAllByRole("link").find((a) => a.getAttribute("href")?.endsWith("/i/b"));
      link.addEventListener("click", (e) => e.preventDefault());
      act(() => link.click());
      const open = sendFeedback.mock.calls.find(([a]) => a.event === "open")[0];
      expect(open).toMatchObject({ rank: 2, layout: "best" });
      expect(open.item.id).toBe("b");
      expect(open.searchId).toBe(sendFeedback.mock.calls[0][0].searchId);
    });

    it("sends nothing when there are no results or the catalogue is a demo", async () => {
      searchByImage.mockResolvedValue({ products: [], catalog: () => [], demo: false });
      start();
      mount();
      await screen.findByText("No matching products");
      expect(sendFeedback).not.toHaveBeenCalled();
    });
  });
});

describe("image search results look like the homepage", () => {
  it("shows every result, the best match included, as the same card with no extra button", async () => {
    searchByImage.mockResolvedValue({ products: [product("a", 0.92), product("b", 0.8), product("c", 0.6)], demo: false });
    act(() => useImageQuery.getState().setFile(new File(["x"], "a.jpg", { type: "image/jpeg" })));
    mount();
    expect(await screen.findByRole("heading", { name: "Best match" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByRole("link", { name: "View item" })).toBeNull();
    expect(screen.queryByText("View item")).toBeNull();
  });
});
