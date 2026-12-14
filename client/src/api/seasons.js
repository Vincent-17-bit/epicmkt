import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { businessDay, seasonDaysLeft } from "@epicmkt/shared";
import { isLive } from "./flash/mode.js";
import { getAllProducts } from "./flash/index.js";
import { shapeProduct } from "./products/shape.js";

const MOCK_KEY = "epicmkt.season";
const SEASONS = {
  christmas: { id: "christmas", name: "Christmas & New Year", theme: "christmas", headline: "Make this Christmas count", subline: "Gifts, food and party picks from shops near you.", endsOn: "2027-01-05" },
  blackfriday: { id: "blackfriday", name: "Black Friday", theme: "blackfriday", headline: "Black Friday. Biggest prices of the year", subline: "One weekend of real discounts from verified shops.", endsOn: "2027-11-30" },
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
  let all;
  if (isLive()) {
    try {
      ties = ((await rpc("season_picks")) ?? []).map((r) => ({ id: r.item_id, giftTitle: r.gift_title ?? "", giftNote: r.gift_note ?? "" }));
    } catch {
      return [];
    }
  } else {
    if (!mockSeasonId()) return [];
    all = await getAllProducts();
    ties = all.slice(0, 4).map((p, i) => ({ id: p.id, giftTitle: GIFTS[i][0], giftNote: GIFTS[i][1] }));
  }
  if (!ties.length) return [];
  all ??= await getAllProducts();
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

// A page that stays open follows the admin: while it is visible it asks again every minute, and at once when the tab is shown again or the phone comes back online.
// So a season that starts at midnight, ends on its last day, or is ended early by the admin changes an open tab within a minute.
export const SEASON_REFRESH_MS = 60 * 1000;
// "always" used to refetch on every tab switch even when the answer was fresh (a burst of switches meant a burst of requests).
// true respects staleTime, so a return to the tab inside 30 s is free. The 60 s poll is unchanged: an open tab still follows an
// admin ending or starting a season within a minute (season.test.jsx).
const live = { staleTime: 30 * 1000, refetchInterval: SEASON_REFRESH_MS, refetchOnWindowFocus: true, refetchOnReconnect: true };

/** The business day, re-read every minute, so "ends in N days" is right after midnight in a tab left open. */
export function useToday() {
  const [day, setDay] = useState(() => businessDay(Date.now()));
  useEffect(() => {
    const tick = () => setDay((d) => { const now = businessDay(Date.now()); return now === d ? d : now; });
    const timer = setInterval(tick, SEASON_REFRESH_MS);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, []);
  return day;
}

export const useSeason = () => useQuery({ queryKey: ["season-live"], queryFn: getLiveSeason, ...live }).data ?? null;
export const useSeasonPicks = (enabled = true) => useQuery({ queryKey: ["season-picks"], queryFn: getSeasonPicks, ...live, enabled }).data ?? [];
export const useItemSeason = (itemId) => useQuery({ queryKey: ["season-item", itemId], queryFn: () => getItemSeason(itemId), ...live, enabled: Boolean(itemId) }).data ?? null;

export const daysLeftOf = (endsOn, now = Date.now()) => seasonDaysLeft({ endsOn }, businessDay(now));
