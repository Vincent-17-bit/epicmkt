export const SEASON_THEMES = ["christmas", "blackfriday", "easter", "ramadhan"];
export const SEASON_LIMITS = { name: 60, headline: 80, subline: 200, giftTitle: 60, giftNote: 160 };

const text = (v) => (typeof v === "string" ? v.trim() : "");
const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** Is a season on right now: switched on and today inside its dates (days are YYYY-MM-DD, Nairobi). */
export const seasonIsLive = (season, today) => Boolean(season?.enabled) && isDay(today) && season.startsOn <= today && today <= season.endsOn;

/** Whole days from today to the last day of the season, counting the last day. */
export const seasonDaysLeft = (season, today) => {
  if (!season || !isDay(today) || !isDay(season.endsOn)) return 0;
  return Math.max(0, Math.round((Date.parse(season.endsOn) - Date.parse(today)) / 86400000) + 1);
};

/** The admin's season form: a named error, or null when it can be saved. */
export const checkSeason = (s) => {
  if (text(s?.name).length < 2 || text(s?.name).length > SEASON_LIMITS.name) return "invalid_season_name";
  if (!isDay(s?.startsOn) || !isDay(s?.endsOn) || s.endsOn < s.startsOn) return "invalid_dates";
  if (text(s?.headline).length > SEASON_LIMITS.headline || text(s?.subline).length > SEASON_LIMITS.subline) return "season_text_too_long";
  return null;
};

/** A shop's own start and end day for an item inside the season: both empty (the whole season) or both set, in order and inside the season, not already over. */
export const checkItemWindow = (season, from, until, today) => {
  if (!from && !until) return null;
  if (!isDay(from) || !isDay(until) || until < from) return "invalid_item_window";
  if (from < season.startsOn || until > season.endsOn || (isDay(today) && until < today)) return "invalid_item_window";
  return null;
};

/** A shop's free gift on a tied item: both optional, the note only counts with a title. */
export const cleanGift = (title, note) => {
  const t = text(title);
  return { giftTitle: t || "", giftNote: t ? text(note) : "" };
};
export const checkGift = (title, note) => {
  const g = cleanGift(title, note);
  if (g.giftTitle && (g.giftTitle.length < 2 || g.giftTitle.length > SEASON_LIMITS.giftTitle)) return "invalid_gift_title";
  if (g.giftNote.length > SEASON_LIMITS.giftNote) return "invalid_gift_note";
  return null;
};
