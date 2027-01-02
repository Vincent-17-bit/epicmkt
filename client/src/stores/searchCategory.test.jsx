import { act, renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { useEffectiveCategory, useSearchCategory } from "./searchCategory.js";

const at = (path) => ({ wrapper: ({ children }) => <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter> });

describe("the category a search runs in", () => {
  beforeEach(() => useSearchCategory.getState().reset());

  it("follows the page: a category page, or the category of the product results", () => {
    expect(renderHook(() => useEffectiveCategory(), at("/c/gyms")).result.current).toBe("gyms");
    expect(renderHook(() => useEffectiveCategory(), at("/products?q=soap&cat=salons")).result.current).toBe("salons");
    expect(renderHook(() => useEffectiveCategory(), at("/")).result.current).toBeNull();
  });

  it("lets a pick made in the search panel win until the page changes", () => {
    const { result } = renderHook(() => useEffectiveCategory(), at("/c/gyms"));
    act(() => useSearchCategory.getState().pick("hardware"));
    expect(result.current).toBe("hardware");
    act(() => useSearchCategory.getState().pick(null));
    expect(result.current).toBeNull();
    act(() => useSearchCategory.getState().reset());
    expect(result.current).toBe("gyms");
  });
});
