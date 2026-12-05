import { useQuery } from "@tanstack/react-query";
import { isLive } from "./flash/mode.js";
import { getAllProducts } from "./flash/index.js";
import { shapeProduct } from "./products/shape.js";

const MOCK_KEY = "epicmkt.season";
const SEASONS = {
  christmas: { id: "christmas", name: "Christmas & New Year", theme: "christmas", headline: "Make this Christmas count", subline: "Gifts, food and party picks from shops near you.", endsOn: "2027-01-05" },
  blackfriday: { id: "blackfriday", name: "Black Friday", theme: "blackfriday", headline: "Black Friday. Biggest prices of the year", subline: "One weekend of real discounts from verified shops.", endsOn: "2026-11-30" },
  easter: { id: "easter", name: "Easter", theme: "easter", headline: "A happy Easter, shop by shop", subline: "Family meals, outfits and gifts for the long weekend.", endsOn: "2027-04-06" },
  ramadhan: { id: "ramadhan", name: "Ramadhan & Eid", theme: "ramadhan", headline: "Ramadhan Kareem", subline: "Iftar and suhoor essentials, dates, modest wear and Eid gifts.", endsOn: "2027-03-20" }
};
const GIFTS = [
  ["Free Christmas tree", "Buy 2 at KES 200 each"],
  ["Free gift card and wrapping", "With this item"],
  ["Free USB flash drive", "Order before 24 Dec"],
  ["", ""]
];

// The demo build has no admin to switch a season on: ?season=christmas turns one on for this browser, ?season=off turns it off.
function mockSeasonId() {
  try {
    const asked = new URLSearchParams(window.location.search).get("season");
    if (asked === "off") localStorage.removeItem(MOCK_KEY);
    else if (asked && SEASONS[asked]) localStorage.setItem(MOCK_KEY, asked);
    return localStorage.getItem(MOCK_KEY);
  } catch {
    return null;
  }
}

async function rpc(name, args) {
  const { supabase } = await import("./applications/supabaseClient");
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}

/** The season that is switched on and inside its dates, or null: the normal site. */
export async function getLiveSeason() {
  if (isLive()) {
    try {
      return (await rpc("season_live")) ?? null;
    } catch {
      return null;
    }
  }
  const id = mockSeasonId();
  return id ? SEASONS[id] : null;
}

/** Items shops tied to the live season, with their gifts: [{ item, giftTitle, giftNote }], at most 24, in the card shape. */
export async function getSeasonPicks() {
  let ties;
  if (isLive()) {
    try {
      ties = ((await rpc("season_picks")) ?? []).map((r) => ({ id: r.item_id, giftTitle: r.gift_title ?? "", giftNote: r.gift_note ?? "" }));
    } catch {
      return [];
    }
  } else {
    if (!mockSeasonId()) return [];
    ties = (await getAllProducts()).slice(0, 4).map((p, i) => ({ id: p.id, giftTitle: GIFTS[i][0], giftNote: GIFTS[i][1] }));
  }
  if (!ties.length) return [];
  const all = await getAllProducts();
  const byId = new Map(all.map((p) => [p.id, p]));
  return ties.filter((t) => byId.has(t.id)).map((t) => ({ item: shapeProduct(byId.get(t.id)), giftTitle: t.giftTitle, giftNote: t.giftNote }));
}

/** The season tie of one item (its gift), or null. */
export async function getItemSeason(itemId) {
  if (!itemId) return null;
  if (isLive()) {
    try {
      return (await rpc("season_item", { p_item: itemId })) ?? null;
    } catch {
      return null;
    }
  }
  const season = await getLiveSeason();
  if (!season) return null;
  const picks = await getSeasonPicks();
  const hit = picks.find((p) => p.item.id === itemId);
  return hit ? { season: season.id, name: season.name, theme: season.theme, endsOn: season.endsOn, giftTitle: hit.giftTitle, giftNote: hit.giftNote } : null;
}

const FIVE_MIN = 5 * 60 * 1000;
export const useSeason = () => useQuery({ queryKey: ["season-live"], queryFn: getLiveSeason, staleTime: FIVE_MIN }).data ?? null;
export const useSeasonPicks = (enabled = true) => useQuery({ queryKey: ["season-picks"], queryFn: getSeasonPicks, staleTime: FIVE_MIN, enabled }).data ?? [];
export const useItemSeason = (itemId) => useQuery({ queryKey: ["season-item", itemId], queryFn: () => getItemSeason(itemId), staleTime: FIVE_MIN, enabled: Boolean(itemId) }).data ?? null;

export const daysLeftOf = (endsOn, now = Date.now()) => {
  const end = Date.parse(`${endsOn}T23:59:59+03:00`);
  return Number.isFinite(end) ? Math.max(0, Math.ceil((end - now) / 86400000)) : 0;
};
