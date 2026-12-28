// Every file the admin downloads says who took it and when. AuthProvider sets the name after sign-in.
import { formatInstant, getUserTimeZone, zonedDay, zonedMinutes } from "@epicmkt/shared";

let downloader = "Unknown admin";

export const setDownloader = (name) => {
  downloader = name || "Unknown admin";
};

export function downloadStamp(now = new Date(), timeZone = getUserTimeZone()) {
  const minutes = zonedMinutes(now, timeZone);
  const clock = `${String(Math.floor(minutes / 60)).padStart(2, "0")}${String(minutes % 60).padStart(2, "0")}`;
  return {
    by: downloader,
    on: `${formatInstant(now, { timeZone, dateStyle: "medium", timeStyle: "short" })} (${timeZone})`,
    file: `${zonedDay(now, timeZone)}-${clock}`,
  };
}

/** "businesses.csv" -> "businesses_2026-12-28-1436.csv" */
export const stampedName = (name, stamp) => name.replace(/(\.[a-z]+)$/i, `_${stamp.file}$1`);
