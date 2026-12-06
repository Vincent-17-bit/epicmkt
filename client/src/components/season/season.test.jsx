import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import NeonStrip from "./NeonStrip.jsx";
import SeasonBand, { SeasonRibbon } from "./SeasonBand.jsx";
import SeasonDeal from "./SeasonDeal.jsx";
import SeasonPicks from "./SeasonPicks.jsx";
import GiftStrip from "./GiftStrip.jsx";
import { getItemSeason, getLiveSeason, getSeasonPicks } from "../../api/seasons.js";

const wrap = (node) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{node}</MemoryRouter></QueryClientProvider>);
beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); localStorage.clear(); window.history.replaceState({}, "", "/"); });

describe("seasons off: the normal site", () => {
  it("renders nothing at all", async () => {
    const { container } = wrap(<><NeonStrip /><SeasonRibbon /><SeasonBand /><SeasonPicks /><SeasonDeal itemId="x" /></>);
    await new Promise((r) => setTimeout(r, 50));
    expect(container).toBeEmptyDOMElement();
    expect(await getLiveSeason()).toBeNull();
    expect(await getSeasonPicks()).toEqual([]);
  });
});

describe("a live season", () => {
  beforeEach(() => window.history.replaceState({}, "", "/?season=christmas"));

  it("turns on from the address and is remembered, and ?season=off turns it back off", async () => {
    expect((await getLiveSeason()).id).toBe("christmas");
    window.history.replaceState({}, "", "/");
    expect((await getLiveSeason()).id).toBe("christmas");
    window.history.replaceState({}, "", "/?season=off");
    expect(await getLiveSeason()).toBeNull();
  });

  it("shows the neon strip, the ribbon and the band", async () => {
    wrap(<><NeonStrip /><SeasonRibbon /><SeasonBand /></>);
    expect(await screen.findByTestId("neon-strip")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByTestId("season-ribbon")).toHaveTextContent("Christmas & New Year is on");
    expect(screen.getByTestId("season-band")).toHaveTextContent("Make this Christmas count");
  });

  it("lists the tied items with their gifts and gives each item its own deal", async () => {
    const picks = await getSeasonPicks();
    expect(picks.length).toBeGreaterThan(0);
    expect(picks[0].giftTitle).toBe("Free Christmas tree");
    wrap(<SeasonPicks />);
    expect(await screen.findByRole("heading", { name: /Christmas & New Year picks/ })).toBeInTheDocument();
    expect((await screen.findAllByTestId("gift-strip")).length).toBeGreaterThan(0);
    const tie = await getItemSeason(picks[0].item.id);
    expect(tie.giftTitle).toBe("Free Christmas tree");
    wrap(<SeasonDeal itemId={picks[0].item.id} />);
    expect(await screen.findByTestId("season-deal")).toHaveTextContent("Free Christmas tree");
    expect(await getItemSeason("not-tied")).toBeNull();
  });

  it("narrows picks to one shop and shows nothing for a shop with none", async () => {
    wrap(<SeasonPicks businessId="no-such-shop" />);
    await waitFor(() => expect(screen.queryByTestId("gift-strip")).toBeNull());
    expect(screen.queryByRole("heading", { name: /picks/ })).toBeNull();
  });
});

describe("GiftStrip", () => {
  it("shows nothing without a gift", () => {
    const { container } = render(<GiftStrip giftTitle="" giftNote="x" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("an open tab follows the admin", () => {
  it("drops the whole season layer within a minute when the season is ended, and brings it back when one starts", async () => {
    window.history.replaceState({}, "", "/?season=christmas");
    const { vi } = await import("vitest");
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      wrap(<><NeonStrip /><SeasonRibbon /><SeasonBand /></>);
      expect(await screen.findByTestId("season-band")).toBeInTheDocument();
      localStorage.removeItem("epicmkt.season");
      window.history.replaceState({}, "", "/");
      await vi.advanceTimersByTimeAsync(61 * 1000);
      await waitFor(() => expect(screen.queryByTestId("season-band")).toBeNull());
      expect(screen.queryByTestId("neon-strip")).toBeNull();
      expect(screen.queryByTestId("season-ribbon")).toBeNull();
      localStorage.setItem("epicmkt.season", "easter");
      await vi.advanceTimersByTimeAsync(61 * 1000);
      expect(await screen.findByTestId("season-band")).toHaveTextContent("A happy Easter");
    } finally {
      vi.useRealTimers();
    }
  });
});
