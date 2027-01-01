import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { TYPE_REGISTRY } from "../../../../shared/src/productType/registry.generated.js";
import { TILES } from "../../data/trendingTiles.js";
import TrendingTiles from "./TrendingTiles.jsx";

describe("TrendingTiles", () => {
  it("always shows every tile, each opening its own product list", () => {
    render(
      <MemoryRouter>
        <TrendingTiles />
      </MemoryRouter>
    );
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(TILES.map((tile) => `/shop/${tile.id}`));
  });

  it("only lists real goods types (never a service) and pictures that exist", () => {
    // Two types that live in the database seeds but not in the generated registry.
    const seeded = ["shoes-eu", "gold-necklace"];
    for (const tile of TILES) {
      expect(tile.types.length).toBeGreaterThan(0);
      for (const type of tile.types) if (!seeded.includes(type)) expect(TYPE_REGISTRY[type]?.[1], type).toBe("good");
      expect(existsSync(resolve(process.cwd(), "public/trending", tile.image))).toBe(true);
    }
  });

  it("keeps kinds apart: phones are only phones, shoes only shoes", () => {
    const types = (id) => TILES.find((tile) => tile.id === id).types;
    expect(types("phones")).toEqual(["phone"]);
    expect(types("shoes")).toEqual(["shoes", "shoes-eu"]);
    expect(types("computers")).not.toContain("phone");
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
});
