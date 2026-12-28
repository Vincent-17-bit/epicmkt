import { getUserTimeZone } from "@epicmkt/shared";
import { api } from "../api/index.js";
import { downloadCsv } from "../components/DataTable/csv.js";

// Exports run in the admin-export function (role check, column allow-list, 10,000 row cap, audit row), never in the browser,
// for every dataset the function covers: payments, businesses, messages and audit. Dates in the file use the admin's own time zone.
export const EXPORT_ROW_CAP = 10_000;

export const EXPORT_ERROR_TEXT = {
  forbidden: "Your role cannot export this data.",
  unauthorized: "Your session ended. Sign in again, then export.",
  rate_limited: "You have exported a lot in the last hour. Wait a few minutes and try again.",
  bad_request: "The export could not be built from this view. Adjust the filters and try again.",
  server_error: "The export failed. Try again in a moment.",
};
export const exportErrorText = (code) => EXPORT_ERROR_TEXT[code] ?? EXPORT_ERROR_TEXT.server_error;

/** Asks the server for the CSV of `dataset` (just `ids` when given), saves it, and tells the admin what came out. Never throws. */
export async function exportThroughServer({ dataset, ids, from, to, toast, timeZone = getUserTimeZone() }) {
  try {
    const result = await api.exportDataset({ dataset, ids, from, to, timeZone });
    downloadCsv(`epicmkt-${dataset}.csv`, result.text.replace(/^\uFEFF/, "")); // the saver adds the byte-order mark itself
    toast?.push({ message: result.truncated ? `Exported the first ${EXPORT_ROW_CAP.toLocaleString()} rows. Narrow the view to get the rest.` : `Exported ${result.rows.toLocaleString()} ${result.rows === 1 ? "row" : "rows"}.` });
    return true;
  } catch (failure) {
    toast?.push({ message: exportErrorText(failure?.code), tone: "error" });
    return false;
  }
}
