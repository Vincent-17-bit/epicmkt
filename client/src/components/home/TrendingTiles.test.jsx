import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { categories } from "../../data/categories.js";
import { TILES } from "../../data/trendingTiles.js";
import TrendingTiles from "./TrendingTiles.jsx";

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
});
