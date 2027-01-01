import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { categories } from "../../data/categories.js";
import { TILES } from "../../data/trendingTiles.js";
import TrendingTiles, { tileHref } from "./TrendingTiles.jsx";

describe("TrendingTiles", () => {
  it("always shows every tile, each opening its category", () => {
    render(
      <MemoryRouter>
        <TrendingTiles />
      </MemoryRouter>
    );
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(TILES.map((tile) => `/c/${tile.id}`));
  });

  it("only points at real categories and pictures that exist", () => {
    for (const tile of TILES) {
      expect(categories.some((c) => c.id === tile.id)).toBe(true);
      expect(existsSync(resolve(process.cwd(), "public/trending", tile.image))).toBe(true);
    }
  });

  it("falls back to the drawing when a photo address stops working", () => {
    const { container } = render(
      <MemoryRouter>
        <TrendingTiles />
      </MemoryRouter>
    );
    const first = container.querySelector("img");
    expect(first).toHaveAttribute("src", TILES[0].photo);
    fireEvent.error(first);
    expect(first).toHaveAttribute("src", `/trending/${TILES[0].image}`);
  });

  it("searches instead when the site does not have that category", () => {
    const tile = TILES[0];
    expect(tileHref(tile, undefined)).toBe(`/c/${tile.id}`);
    expect(tileHref(tile, [{ id: tile.id }])).toBe(`/c/${tile.id}`);
    expect(tileHref(tile, [{ id: "bakery" }])).toBe("/search?q=Phones");
  });
});
