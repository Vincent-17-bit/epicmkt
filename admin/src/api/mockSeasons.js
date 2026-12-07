import { businessDay, checkSeason, seasonIsLive } from "@epicmkt/shared";
import { ApiError } from "./errors.js";

const wait = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));
const today = () => businessDay(Date.now());
const year = new Date().getFullYear();

let seasons = [
  { id: "christmas", name: "Christmas & New Year", theme: "christmas", headline: "Make this Christmas count", subline: "Gifts, food and party picks from shops near you.", startsOn: `${year}-12-01`, endsOn: `${year + 1}-01-05`, enabled: false, tied: 0 },
  { id: "blackfriday", name: "Black Friday", theme: "blackfriday", headline: "Black Friday. Biggest prices of the year", subline: "One weekend of real discounts from verified shops.", startsOn: `${year}-11-27`, endsOn: `${year}-11-30`, enabled: false, tied: 0 },
  { id: "easter", name: "Easter", theme: "easter", headline: "A happy Easter, shop by shop", subline: "Family meals, outfits and gifts for the long weekend.", startsOn: `${year}-04-03`, endsOn: `${year}-04-06`, enabled: false, tied: 0 },
  { id: "ramadhan", name: "Ramadhan & Eid", theme: "ramadhan", headline: "Ramadhan Kareem", subline: "Iftar and suhoor essentials, dates, modest wear and Eid gifts.", startsOn: `${year}-02-18`, endsOn: `${year}-03-20`, enabled: false, tied: 0 }
];
const view = () => seasons.map((s) => ({ ...s, live: seasonIsLive(s, today()) }));

export async function getSeasons() {
  await wait();
  return view();
}

export async function saveSeason(next, reason) {
  await wait();
  if (!reason || reason.trim().length < 5) throw new ApiError("reason_required");
  const found = seasons.find((s) => s.id === next.id);
  if (!found) throw new ApiError("unknown_season");
  const problem = checkSeason(next);
  if (problem) throw new ApiError(problem);
  if (next.enabled && seasons.some((s) => s.enabled && s.id !== next.id && s.startsOn <= next.endsOn && s.endsOn >= next.startsOn)) throw new ApiError("season_overlap");
  seasons = seasons.map((s) => (s.id === next.id ? { ...s, name: next.name.trim(), headline: next.headline.trim(), subline: next.subline.trim(), startsOn: next.startsOn, endsOn: next.endsOn, enabled: Boolean(next.enabled) } : s));
  return view();
}

export async function seasonsDefault() {
  await wait();
  seasons = seasons.map((s) => ({ ...s, enabled: false, tied: 0 }));
  return view();
}
